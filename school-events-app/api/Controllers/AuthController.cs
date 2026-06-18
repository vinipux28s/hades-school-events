using System.Net;
using api.Contracts.Auth;
using api.Data.Enums;
using api.Options;
using api.Services.Auth;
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
        if (!string.IsNullOrWhiteSpace(_externalAuthOptions.PublicOrigin))
        {
            return $"{_externalAuthOptions.PublicOrigin.TrimEnd('/')}/api/auth/callback/{provider}";
        }

        return Url.ActionLink(
                   nameof(ExternalLoginCallback),
                   values: new { provider },
                   protocol: Request.Scheme)
               ?? throw new AuthException("Unable to generate callback URI.", HttpStatusCode.InternalServerError);
    }

    private string BuildFinalRedirectUrl(ExternalLoginResult result)
    {
        var destination = result.Platform switch
        {
            ClientPlatform.Web => _externalAuthOptions.WebCallbackUrl,
            ClientPlatform.Desktop => _externalAuthOptions.AppCallbackUrl,
            ClientPlatform.Android => _externalAuthOptions.AppCallbackUrl,
            ClientPlatform.Ios => _externalAuthOptions.AppCallbackUrl,
            _ => throw new AuthException("Unsupported client platform.", HttpStatusCode.BadRequest)
        };

        return Microsoft.AspNetCore.WebUtilities.QueryHelpers.AddQueryString(
            destination,
            "token",
            result.Auth.AccessToken);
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
