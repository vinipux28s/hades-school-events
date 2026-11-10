using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Net;
using api.Contracts.Auth;
using api.Data.Enums;
using api.Options;
using api.Services.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    IAuthService authService,
    IOptions<ExternalAuthOptions> externalAuthOptions) : ControllerBase
{
    private readonly IAuthService _authService = authService;
    private readonly ExternalAuthOptions _externalAuthOptions = externalAuthOptions.Value;

    [HttpPost("register")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        return await ExecuteAsync(() => _authService.RegisterLocalAsync(request, cancellationToken));
    }

    [HttpPost("login")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> Login(
        [FromBody] LocalLoginRequest request,
        CancellationToken cancellationToken)
    {
        return await ExecuteAsync(() => _authService.LoginLocalAsync(request, cancellationToken));
    }

    [HttpPost("refresh")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<AuthResponse>> Refresh(
        [FromBody] RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        return await ExecuteAsync(() => _authService.RefreshAsync(request, cancellationToken));
    }

    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(
        [FromBody] RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.LogoutAsync(request, cancellationToken);
        return NoContent();
    }

    [Authorize]
    [HttpPost("password")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthResponse>> SetLocalPassword(
        [FromBody] SetLocalPasswordRequest request,
        CancellationToken cancellationToken)
    {
        return await ExecuteAsync(() => _authService.SetLocalPasswordAsync(GetAuthenticatedUserContext(), request, cancellationToken));
    }

    [HttpGet("login/{provider}/{platform}")]
    public async Task<IActionResult> StartExternalLogin(
        string provider,
        string platform,
        CancellationToken cancellationToken)
    {
        if (!TryParseProvider(provider, out var identityProvider))
        {
            return Problem("Unsupported identity provider.", statusCode: StatusCodes.Status400BadRequest);
        }

        if (!TryParsePlatform(platform, out var clientPlatform))
        {
            return Problem("Unsupported client platform.", statusCode: StatusCodes.Status400BadRequest);
        }

        try
        {
            var callbackUri = BuildCallbackUri(provider);
            var challenge = await _authService.StartExternalLoginAsync(
                identityProvider,
                clientPlatform,
                callbackUri,
                Request.Headers.UserAgent.ToString(),
                HttpContext.Connection.RemoteIpAddress?.ToString(),
                cancellationToken);

            return Redirect(challenge.AuthorizationUrl);
        }
        catch (AuthException exception)
        {
            return Problem(exception.Message, statusCode: (int)exception.StatusCode);
        }
    }

    [HttpGet("callback/{provider}")]
    public async Task<IActionResult> ExternalLoginCallback(
        string provider,
        [FromQuery] string? code,
        [FromQuery] string? state,
        [FromQuery] string? error,
        CancellationToken cancellationToken)
    {
        if (!TryParseProvider(provider, out var identityProvider))
        {
            return Problem("Unsupported identity provider.", statusCode: StatusCodes.Status400BadRequest);
        }

        if (!string.IsNullOrWhiteSpace(error))
        {
            return Problem($"External provider returned an error: {error}.", statusCode: StatusCodes.Status400BadRequest);
        }

        try
        {
            var request = new ExternalLoginCallbackRequest(
                identityProvider,
                code ?? string.Empty,
                state ?? string.Empty,
                BuildCallbackUri(provider));

            var result = await _authService.ExternalLoginCallbackAsync(request, cancellationToken);
            return Redirect(BuildFinalRedirectUrl(result));
        }
        catch (AuthException exception)
        {
            return Problem(exception.Message, statusCode: (int)exception.StatusCode);
        }
    }

    [HttpGet("success")]
    public ContentResult Success([FromQuery] string token, [FromQuery] string refreshToken)
    {
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(refreshToken))
        {
            throw new AuthException("Missing authentication token.", HttpStatusCode.BadRequest);
        }
        const string html = """
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Login Successful</title>
  <style>
    :root {
      color-scheme: light;
      font-family: "Segoe UI", system-ui, sans-serif;
      background: linear-gradient(135deg, #f6f8fc 0%, #eef3ff 100%);
      color: #152033;
    }

    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }

    main {
      width: min(460px, 100%);
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid rgba(21, 32, 51, 0.08);
      border-radius: 20px;
      box-shadow: 0 24px 60px rgba(28, 44, 77, 0.14);
      padding: 40px 32px;
      text-align: center;
    }

    h1 {
      margin: 0 0 12px;
      font-size: 2rem;
    }

    p {
      margin: 0;
      color: #51607a;
      line-height: 1.6;
    }

    a {
      display: inline-block;
      margin-top: 28px;
      padding: 14px 22px;
      border-radius: 999px;
      background: #1a56db;
      color: #fff;
      font-weight: 600;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <main>
    <h1>Login Successful!</h1>
    <p>Your account is ready. If the app does not reopen automatically, use the button below.</p>
    <a id="return-to-app" href="#">Return to App</a>
    <p style="margin-top: 18px;">You can now safely close this browser window.</p>
  </main>
  <script>
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const refreshToken = params.get('refreshToken');

    if (token && refreshToken) {
      const deepLink = 'hades-app://auth?token=' + encodeURIComponent(token) + '&refreshToken=' + encodeURIComponent(refreshToken);
      const button = document.getElementById('return-to-app');
      if (button) {
        button.href = deepLink;
      }

      window.location.href = deepLink;
    }
  </script>
</body>
</html>
""";

        return Content(html, "text/html");
    }

    private async Task<ActionResult<AuthResponse>> ExecuteAsync(Func<Task<AuthResponse>> action)
    {
        try
        {
            return Ok(await action());
        }
        catch (AuthException exception)
        {
            return Problem(exception.Message, statusCode: (int)exception.StatusCode);
        }
    }

    private string BuildCallbackUri(string provider)
    {
        return Url.ActionLink(
                   nameof(ExternalLoginCallback),
                   values: new { provider },
                   protocol: Request.Scheme)
               ?? throw new AuthException("Unable to generate callback URI.", HttpStatusCode.InternalServerError);
    }

    private string BuildFinalRedirectUrl(ExternalLoginResult result)
    {
        return result.Platform switch
        {
            ClientPlatform.Web => QueryHelpers.AddQueryString(
                _externalAuthOptions.WebCallbackUrl,
                new Dictionary<string, string?>
                {
                    ["token"] = result.Auth.AccessToken,
                    ["refreshToken"] = result.Auth.RefreshToken
                }),
            ClientPlatform.Desktop => BuildNativeSuccessUrl(result.Auth.AccessToken, result.Auth.RefreshToken),
            ClientPlatform.Android => BuildNativeSuccessUrl(result.Auth.AccessToken, result.Auth.RefreshToken),
            ClientPlatform.Ios => BuildNativeSuccessUrl(result.Auth.AccessToken, result.Auth.RefreshToken),
            _ => throw new AuthException("Unsupported client platform.", HttpStatusCode.BadRequest)
        };
    }

    private string BuildNativeSuccessUrl(string token, string refreshToken)
    {
        var successUrl = Url.ActionLink(nameof(Success), values: null, protocol: Request.Scheme)
            ?? throw new AuthException("Unable to generate native success URL.", HttpStatusCode.InternalServerError);

        return QueryHelpers.AddQueryString(
            successUrl,
            new Dictionary<string, string?>
            {
                ["token"] = token,
                ["refreshToken"] = refreshToken
            });
    }

    private AuthenticatedUserContext GetAuthenticatedUserContext()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        var email = User.FindFirstValue(ClaimTypes.Email)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Email);

        if (!Guid.TryParse(userIdValue, out var userId) || string.IsNullOrWhiteSpace(email))
        {
            throw new AuthException("Authenticated user context is missing.", HttpStatusCode.Unauthorized);
        }

        return new AuthenticatedUserContext(userId, email);
    }

    private static bool TryParseProvider(string provider, out IdentityProvider identityProvider)
    {
        return Enum.TryParse(provider, true, out identityProvider) &&
               identityProvider is IdentityProvider.Google or IdentityProvider.GitHub;
    }

    private static bool TryParsePlatform(string platform, out ClientPlatform clientPlatform)
    {
        return Enum.TryParse(platform, true, out clientPlatform) &&
               clientPlatform is ClientPlatform.Web or ClientPlatform.Desktop or ClientPlatform.Android or ClientPlatform.Ios;
    }
}
