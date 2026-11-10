using api.Contracts.Auth;
using api.Data.Entities;
using api.Data.Enums;

namespace api.Services.Auth;

public interface IAuthService
{
    Task<AuthResponse> RegisterLocalAsync(RegisterRequest request, CancellationToken cancellationToken);

    Task<AuthResponse> LoginLocalAsync(LocalLoginRequest request, CancellationToken cancellationToken);

    Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken cancellationToken);

    Task LogoutAsync(RefreshTokenRequest request, CancellationToken cancellationToken);

    Task<AuthResponse> CreateAuthResponseForUserAsync(User user, CancellationToken cancellationToken);

    Task<AuthResponse> SetLocalPasswordAsync(
        AuthenticatedUserContext userContext,
        SetLocalPasswordRequest request,
        CancellationToken cancellationToken);

    Task<ExternalChallengeResponse> StartExternalLoginAsync(
        IdentityProvider provider,
        ClientPlatform platform,
        string callbackUri,
        string? userAgent,
        string? ipAddress,
        CancellationToken cancellationToken);

    Task<ExternalLoginResult> ExternalLoginCallbackAsync(
        ExternalLoginCallbackRequest request,
        CancellationToken cancellationToken);
}
