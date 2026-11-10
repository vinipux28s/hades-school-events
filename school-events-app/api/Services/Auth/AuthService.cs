using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using api.Contracts.Auth;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Options;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace api.Services.Auth;

public sealed class AuthService(
    SchoolEventsDbContext dbContext,
    IPasswordHasher<User> passwordHasher,
    ITokenService tokenService,
    IHttpClientFactory httpClientFactory,
    IDistributedCache distributedCache,
    IOptions<ExternalAuthOptions> externalAuthOptions,
    IOptions<JwtOptions> jwtOptions,
    TimeProvider timeProvider,
    api.Services.Notifications.INotificationOutbox notificationOutbox) : IAuthService
{
    private const string GoogleScope = "openid email profile";
    private const string GitHubScope = "read:user user:email";
    private const string StateCachePrefix = "oauth-state:";

    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IPasswordHasher<User> _passwordHasher = passwordHasher;
    private readonly ITokenService _tokenService = tokenService;
    private readonly IHttpClientFactory _httpClientFactory = httpClientFactory;
    private readonly IDistributedCache _distributedCache = distributedCache;
    private readonly ExternalAuthOptions _externalAuthOptions = externalAuthOptions.Value;
    private readonly JwtOptions _jwtOptions = jwtOptions.Value;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly api.Services.Notifications.INotificationOutbox _notificationOutbox = notificationOutbox;

    public async Task<AuthResponse> RegisterLocalAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        var displayName = NormalizeDisplayName(request.DisplayName, email);
        var now = _timeProvider.GetUtcNow();

        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Email == email, cancellationToken);

        if (user is not null)
        {
            var message = user.Identities.Any(identity => identity.Provider == IdentityProvider.Local)
                ? "A local password is already configured for this email."
                : "This email is already registered through Google or GitHub. Sign in with that provider first to add a password.";
            throw new AuthException(message, HttpStatusCode.Conflict);
        }

        user = new User
        {
            Id = Guid.NewGuid(),
            Email = email,
            DisplayName = displayName,
            Role = UserRole.Student,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        user.Identities.Add(new UserIdentity
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Provider = IdentityProvider.Local,
            PasswordHash = _passwordHasher.HashPassword(user, request.Password),
            LinkedAtUtc = now,
            LastSignInAtUtc = now
        });

        _dbContext.Users.Add(user);

        NotificationJob? welcomeJob = null;
        await using (var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            await _dbContext.SaveChangesAsync(cancellationToken);

            try
            {
                welcomeJob = await _notificationOutbox.EnqueueAsync(
                    new api.Services.Notifications.OutboxNotificationRequest(
                        api.Data.Enums.NotificationJobType.UserRegistered,
                        "Welcome to Hades",
                        $"Welcome {user.DisplayName ?? user.Email}! Your account is ready.",
                        $"welcome:user:{user.Id}",
                        user.Id,
                        null,
                        null,
                        new { userEmail = user.Email, displayName = user.DisplayName }),
                    cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
            catch
            {
                // Do not block registration on welcome notification staging failures.
            }

            await transaction.CommitAsync(cancellationToken);
        }

        if (welcomeJob is not null)
        {
            try
            {
                await _notificationOutbox.SignalInsertedJobsAsync([welcomeJob.Id], cancellationToken);
            }
            catch
            {
                // Best-effort worker wake-up only.
            }
        }

        return await IssueAuthResponseAsync(user, cancellationToken);
    }

    public async Task<AuthResponse> LoginLocalAsync(LocalLoginRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);

        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Email == email, cancellationToken)
            ?? throw new AuthException("Invalid email or password.", HttpStatusCode.Unauthorized);

        var localIdentity = user.Identities.SingleOrDefault(identity => identity.Provider == IdentityProvider.Local)
            ?? throw new AuthException("Invalid email or password.", HttpStatusCode.Unauthorized);

        var verificationResult = _passwordHasher.VerifyHashedPassword(user, localIdentity.PasswordHash!, request.Password);
        if (verificationResult == PasswordVerificationResult.Failed)
        {
            throw new AuthException("Invalid email or password.", HttpStatusCode.Unauthorized);
        }

        if (verificationResult == PasswordVerificationResult.SuccessRehashNeeded)
        {
            localIdentity.PasswordHash = _passwordHasher.HashPassword(user, request.Password);
        }

        var now = _timeProvider.GetUtcNow();
        localIdentity.LastSignInAtUtc = now;
        user.UpdatedAtUtc = now;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await IssueAuthResponseAsync(user, cancellationToken);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            throw new AuthException("Refresh token is required.", HttpStatusCode.BadRequest);
        }

        var tokenHash = HashRefreshToken(request.RefreshToken);
        var now = _timeProvider.GetUtcNow();

        var refreshToken = await _dbContext.RefreshTokens
            .Include(token => token.User)
            .ThenInclude(user => user.Identities)
            .SingleOrDefaultAsync(token => token.TokenHash == tokenHash, cancellationToken)
            ?? throw new AuthException("Invalid or expired refresh token.", HttpStatusCode.Unauthorized);

        if (!refreshToken.IsActive(now))
        {
            throw new AuthException("Invalid or expired refresh token.", HttpStatusCode.Unauthorized);
        }

        refreshToken.UsedAtUtc = now;
        refreshToken.User.UpdatedAtUtc = now;

        return await IssueAuthResponseAsync(refreshToken.User, cancellationToken);
    }

    public async Task LogoutAsync(RefreshTokenRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            return;
        }

        var tokenHash = HashRefreshToken(request.RefreshToken);
        var now = _timeProvider.GetUtcNow();
        var refreshToken = await _dbContext.RefreshTokens
            .SingleOrDefaultAsync(token => token.TokenHash == tokenHash, cancellationToken);

        if (refreshToken is null || refreshToken.RevokedAtUtc is not null)
        {
            return;
        }

        refreshToken.RevokedAtUtc = now;
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<AuthResponse> SetLocalPasswordAsync(
        AuthenticatedUserContext userContext,
        SetLocalPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Id == userContext.UserId, cancellationToken)
            ?? throw new AuthException("Authenticated user could not be found.", HttpStatusCode.Unauthorized);

        if (!string.Equals(user.Email, NormalizeEmail(userContext.Email), StringComparison.Ordinal))
        {
            throw new AuthException("Authenticated user context is invalid.", HttpStatusCode.Unauthorized);
        }

        if (user.Identities.Any(identity => identity.Provider == IdentityProvider.Local))
        {
            throw new AuthException("A local password is already configured for this account.", HttpStatusCode.Conflict);
        }

        var now = _timeProvider.GetUtcNow();
        var localIdentity = new UserIdentity
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Provider = IdentityProvider.Local,
            PasswordHash = _passwordHasher.HashPassword(user, request.Password),
            LinkedAtUtc = now,
            LastSignInAtUtc = now
        };

        _dbContext.UserIdentities.Add(localIdentity);

        await _dbContext.SaveChangesAsync(cancellationToken);

        var refreshedUser = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleAsync(existingUser => existingUser.Id == user.Id, cancellationToken);

        return await IssueAuthResponseAsync(refreshedUser, cancellationToken);
    }

    public Task<ExternalChallengeResponse> StartExternalLoginAsync(
        IdentityProvider provider,
        ClientPlatform platform,
        string callbackUri,
        string? userAgent,
        string? ipAddress,
        CancellationToken cancellationToken)
    {
        if (provider == IdentityProvider.Local)
        {
            throw new AuthException("Local identities do not support OAuth login.", HttpStatusCode.BadRequest);
        }

        var state = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var authorizationRequest = BuildAuthorizationUrl(provider, callbackUri, state);
        var statePayload = new OAuthStatePayload(
            platform,
            provider,
            userAgent,
            ipAddress,
            _timeProvider.GetUtcNow());

        return StoreStateAndReturnChallengeAsync(state, statePayload, authorizationRequest.AuthorizationUrl, cancellationToken);
    }

    private async Task<ExternalChallengeResponse> StoreStateAndReturnChallengeAsync(
        string state,
        OAuthStatePayload statePayload,
        string authorizationUrl,
        CancellationToken cancellationToken)
    {
        await _distributedCache.SetStringAsync(
            GetStateCacheKey(state),
            JsonSerializer.Serialize(statePayload),
            new DistributedCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(_externalAuthOptions.OAuthStateLifetimeMinutes)
            },
            cancellationToken);

        return new ExternalChallengeResponse(authorizationUrl, state);
    }

    public async Task<ExternalLoginResult> ExternalLoginCallbackAsync(
        ExternalLoginCallbackRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Provider == IdentityProvider.Local)
        {
            throw new AuthException("Local identities cannot be used for external callbacks.", HttpStatusCode.BadRequest);
        }

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new AuthException("Missing OAuth authorization code.", HttpStatusCode.BadRequest);
        }

        var statePayload = await GetAndDeleteStatePayloadAsync(request.State, request.Provider, cancellationToken);

        var externalIdentity = await ExchangeCodeForExternalIdentityAsync(
            request.Provider,
            request.Code,
            request.CallbackUri,
            cancellationToken);

        var now = _timeProvider.GetUtcNow();

        await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

        var linkedIdentity = await _dbContext.UserIdentities
            .Include(userIdentity => userIdentity.User)
            .ThenInclude(user => user.Identities)
            .SingleOrDefaultAsync(
                userIdentity =>
                    userIdentity.Provider == request.Provider &&
                    userIdentity.ProviderSubject == externalIdentity.ProviderSubject,
                cancellationToken);

        if (linkedIdentity is not null)
        {
            linkedIdentity.LastSignInAtUtc = now;
            linkedIdentity.User.UpdatedAtUtc = now;
            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            var auth = await IssueAuthResponseAsync(linkedIdentity.User, cancellationToken);
            return new ExternalLoginResult(auth, statePayload.Platform);
        }

        var normalizedEmail = NormalizeEmail(externalIdentity.Email);

        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Email == normalizedEmail, cancellationToken);

        if (user is null)
        {
            user = new User
            {
                Id = Guid.NewGuid(),
                Email = normalizedEmail,
                DisplayName = NormalizeDisplayName(externalIdentity.DisplayName, normalizedEmail),
                Role = UserRole.Student,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };

            _dbContext.Users.Add(user);
        }
        else
        {
            user.UpdatedAtUtc = now;
        }

        var existingProviderLink = user.Identities.SingleOrDefault(identity => identity.Provider == request.Provider);
        if (existingProviderLink is not null)
        {
            throw new AuthException(
                $"This email is already linked to a different {request.Provider} account.",
                HttpStatusCode.Conflict);
        }

        var newIdentity = new UserIdentity
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Provider = request.Provider,
            ProviderSubject = externalIdentity.ProviderSubject,
            LinkedAtUtc = now,
            LastSignInAtUtc = now
        };

        _dbContext.UserIdentities.Add(newIdentity);

        await _dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var authResponse = await IssueAuthResponseAsync(user, cancellationToken);
        return new ExternalLoginResult(authResponse, statePayload.Platform);
    }

    public async Task<AuthResponse> CreateAuthResponseForUserAsync(User user, CancellationToken cancellationToken)
    {
        return await IssueAuthResponseAsync(user, cancellationToken);
    }

    private async Task<AuthResponse> IssueAuthResponseAsync(User user, CancellationToken cancellationToken)
    {
        var refreshToken = CreateRefreshToken(user.Id);
        _dbContext.RefreshTokens.Add(refreshToken.Entity);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return await _tokenService.CreateAuthResponseAsync(user, refreshToken.PlaintextToken, cancellationToken);
    }

    private RefreshTokenIssue CreateRefreshToken(Guid userId)
    {
        var plaintextToken = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(64));
        var now = _timeProvider.GetUtcNow();

        return new RefreshTokenIssue(
            plaintextToken,
            new RefreshToken
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                TokenHash = HashRefreshToken(plaintextToken),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddDays(_jwtOptions.RefreshTokenLifetimeDays)
            });
    }

    private static string HashRefreshToken(string refreshToken)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken));
        return Convert.ToHexString(hash);
    }

    private async Task<OAuthStatePayload> GetAndDeleteStatePayloadAsync(
        string state,
        IdentityProvider provider,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(state))
        {
            throw new AuthException("Missing OAuth state.", HttpStatusCode.BadRequest);
        }

        var cacheKey = GetStateCacheKey(state);
        var serializedPayload = await _distributedCache.GetStringAsync(cacheKey, cancellationToken);
        await _distributedCache.RemoveAsync(cacheKey, cancellationToken);

        if (string.IsNullOrWhiteSpace(serializedPayload))
        {
            throw new AuthException("Invalid or expired OAuth state.", HttpStatusCode.BadRequest);
        }

        var payload = JsonSerializer.Deserialize<OAuthStatePayload>(serializedPayload)
            ?? throw new AuthException("Invalid OAuth state payload.", HttpStatusCode.BadRequest);

        if (payload.Provider != provider)
        {
            throw new AuthException("OAuth state provider mismatch.", HttpStatusCode.BadRequest);
        }

        if (!Enum.IsDefined(payload.Platform))
        {
            throw new AuthException("OAuth state platform mismatch.", HttpStatusCode.BadRequest);
        }

        return payload;
    }

    private AuthorizationRequest BuildAuthorizationUrl(
        IdentityProvider provider,
        string callbackUri,
        string state)
    {
        return provider switch
        {
            IdentityProvider.Google => BuildGoogleAuthorizationRequest(callbackUri, state),
            IdentityProvider.GitHub => new AuthorizationRequest(
                QueryHelpers.AddQueryString(
                    "https://github.com/login/oauth/authorize",
                    new Dictionary<string, string?>
                    {
                        ["client_id"] = _externalAuthOptions.GitHub.ClientId,
                        ["redirect_uri"] = callbackUri,
                        ["scope"] = GitHubScope,
                        ["state"] = state
                    }),
                _externalAuthOptions.GitHub.ClientId),
            _ => throw new AuthException("Unsupported identity provider.", HttpStatusCode.BadRequest)
        };
    }

    private async Task<ExternalIdentityPayload> ExchangeCodeForExternalIdentityAsync(
        IdentityProvider provider,
        string code,
        string callbackUri,
        CancellationToken cancellationToken)
    {
        return provider switch
        {
            IdentityProvider.Google => await ExchangeGoogleCodeAsync(code, callbackUri, cancellationToken),
            IdentityProvider.GitHub => await ExchangeGitHubCodeAsync(code, callbackUri, cancellationToken),
            _ => throw new AuthException("Unsupported identity provider.", HttpStatusCode.BadRequest)
        };
    }

    private async Task<ExternalIdentityPayload> ExchangeGoogleCodeAsync(
        string code,
        string callbackUri,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_externalAuthOptions.Google.Web.ClientId) ||
            string.IsNullOrWhiteSpace(_externalAuthOptions.Google.Web.ClientSecret))
        {
            throw new AuthException("Google OAuth web credentials are not configured.", HttpStatusCode.BadRequest);
        }

        var client = _httpClientFactory.CreateClient(AuthHttpClientNames.Google);
        var payload = new Dictionary<string, string>
        {
            ["client_id"] = _externalAuthOptions.Google.Web.ClientId,
            ["client_secret"] = _externalAuthOptions.Google.Web.ClientSecret,
            ["code"] = code,
            ["grant_type"] = "authorization_code",
            ["redirect_uri"] = callbackUri
        };

        using var tokenResponse = await client.PostAsync(
            "https://oauth2.googleapis.com/token",
            new FormUrlEncodedContent(payload),
            cancellationToken);

        if (!tokenResponse.IsSuccessStatusCode)
        {
            throw new AuthException("Google token exchange failed.", HttpStatusCode.BadGateway);
        }

        var tokenPayload = await tokenResponse.Content.ReadFromJsonAsync<GoogleTokenResponse>(cancellationToken)
            ?? throw new AuthException("Google token exchange returned an empty response.", HttpStatusCode.BadGateway);

        using var userInfoRequest = new HttpRequestMessage(HttpMethod.Get, "https://openidconnect.googleapis.com/v1/userinfo");
        userInfoRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenPayload.AccessToken);

        using var userInfoResponse = await client.SendAsync(userInfoRequest, cancellationToken);
        if (!userInfoResponse.IsSuccessStatusCode)
        {
            throw new AuthException("Google user info request failed.", HttpStatusCode.BadGateway);
        }

        var userInfo = await userInfoResponse.Content.ReadFromJsonAsync<GoogleUserInfoResponse>(cancellationToken)
            ?? throw new AuthException("Google user info response was empty.", HttpStatusCode.BadGateway);

        if (!userInfo.EmailVerified || string.IsNullOrWhiteSpace(userInfo.Email))
        {
            throw new AuthException("Google account does not expose a verified email address.", HttpStatusCode.Forbidden);
        }

        return new ExternalIdentityPayload(
            userInfo.Subject,
            userInfo.Email,
            userInfo.Name);
    }

    private async Task<ExternalIdentityPayload> ExchangeGitHubCodeAsync(
        string code,
        string callbackUri,
        CancellationToken cancellationToken)
    {
        var client = _httpClientFactory.CreateClient(AuthHttpClientNames.GitHub);
        using var tokenRequest = new HttpRequestMessage(HttpMethod.Post, "https://github.com/login/oauth/access_token")
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = _externalAuthOptions.GitHub.ClientId,
                ["client_secret"] = _externalAuthOptions.GitHub.ClientSecret,
                ["code"] = code,
                ["redirect_uri"] = callbackUri
            })
        };
        tokenRequest.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        using var tokenResponse = await client.SendAsync(tokenRequest, cancellationToken);
        if (!tokenResponse.IsSuccessStatusCode)
        {
            throw new AuthException("GitHub token exchange failed.", HttpStatusCode.BadGateway);
        }

        var tokenPayload = await tokenResponse.Content.ReadFromJsonAsync<GitHubTokenResponse>(cancellationToken)
            ?? throw new AuthException("GitHub token exchange returned an empty response.", HttpStatusCode.BadGateway);

        using var userRequest = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com/user");
        userRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenPayload.AccessToken);

        using var userResponse = await client.SendAsync(userRequest, cancellationToken);
        if (!userResponse.IsSuccessStatusCode)
        {
            throw new AuthException("GitHub user lookup failed.", HttpStatusCode.BadGateway);
        }

        var userPayload = await userResponse.Content.ReadFromJsonAsync<GitHubUserResponse>(cancellationToken)
            ?? throw new AuthException("GitHub user response was empty.", HttpStatusCode.BadGateway);

        using var emailRequest = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com/user/emails");
        emailRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenPayload.AccessToken);

        using var emailResponse = await client.SendAsync(emailRequest, cancellationToken);
        if (!emailResponse.IsSuccessStatusCode)
        {
            throw new AuthException("GitHub email lookup failed.", HttpStatusCode.BadGateway);
        }

        var emails = await emailResponse.Content.ReadFromJsonAsync<List<GitHubEmailResponse>>(cancellationToken)
            ?? throw new AuthException("GitHub email response was empty.", HttpStatusCode.BadGateway);

        var verifiedEmail = emails
            .Where(email => email.Verified)
            .OrderByDescending(email => email.Primary)
            .Select(email => email.Email)
            .FirstOrDefault();

        if (string.IsNullOrWhiteSpace(verifiedEmail))
        {
            throw new AuthException("GitHub account does not expose a verified email address.", HttpStatusCode.Forbidden);
        }

        return new ExternalIdentityPayload(
            userPayload.Id.ToString(),
            verifiedEmail,
            userPayload.Name ?? userPayload.Login);
    }

    private static string NormalizeEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            throw new AuthException("Email is required.", HttpStatusCode.BadRequest);
        }

        return email.Trim().ToLowerInvariant();
    }

    private static string NormalizeDisplayName(string? displayName, string email)
    {
        if (!string.IsNullOrWhiteSpace(displayName))
        {
            return displayName.Trim();
        }

        var separatorIndex = email.IndexOf('@');
        return separatorIndex > 0 ? email[..separatorIndex] : email;
    }

    private static string GetStateCacheKey(string state) => $"{StateCachePrefix}{state}";

    private AuthorizationRequest BuildGoogleAuthorizationRequest(string callbackUri, string state)
    {
        var clientId = _externalAuthOptions.Google.Web.ClientId;

        if (string.IsNullOrWhiteSpace(clientId))
        {
            throw new AuthException("Google OAuth web client is not configured.", HttpStatusCode.BadRequest);
        }

        return new AuthorizationRequest(
            QueryHelpers.AddQueryString(
                "https://accounts.google.com/o/oauth2/v2/auth",
                new Dictionary<string, string?>
                {
                    ["client_id"] = clientId,
                    ["redirect_uri"] = callbackUri,
                    ["response_type"] = "code",
                    ["scope"] = GoogleScope,
                    ["state"] = state,
                    ["access_type"] = "offline",
                    ["prompt"] = "select_account"
                }),
            clientId);
    }

    private sealed record ExternalIdentityPayload(
        string ProviderSubject,
        string Email,
        string? DisplayName);

    private sealed record AuthorizationRequest(
        string AuthorizationUrl,
        string ClientId);

    private sealed record OAuthStatePayload(
        ClientPlatform Platform,
        IdentityProvider Provider,
        string? UserAgent,
        string? IpAddress,
        DateTimeOffset CreatedAtUtc);

    private sealed record RefreshTokenIssue(
        string PlaintextToken,
        RefreshToken Entity);

    private sealed class GoogleTokenResponse
    {
        [JsonPropertyName("access_token")]
        public string AccessToken { get; set; } = string.Empty;
    }

    private sealed class GoogleUserInfoResponse
    {
        [JsonPropertyName("sub")]
        public string Subject { get; set; } = string.Empty;

        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;

        [JsonPropertyName("email_verified")]
        public bool EmailVerified { get; set; }

        [JsonPropertyName("name")]
        public string? Name { get; set; }
    }

    private sealed class GitHubTokenResponse
    {
        [JsonPropertyName("access_token")]
        public string AccessToken { get; set; } = string.Empty;
    }

    private sealed class GitHubUserResponse
    {
        [JsonPropertyName("id")]
        public long Id { get; set; }

        [JsonPropertyName("login")]
        public string Login { get; set; } = string.Empty;

        [JsonPropertyName("name")]
        public string? Name { get; set; }
    }

    private sealed class GitHubEmailResponse
    {
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;

        [JsonPropertyName("verified")]
        public bool Verified { get; set; }

        [JsonPropertyName("primary")]
        public bool Primary { get; set; }
    }
}
