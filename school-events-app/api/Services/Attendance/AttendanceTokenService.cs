using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using api.Options;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace api.Services.Attendance;

public sealed class AttendanceTokenService(
    IOptions<AttendanceTokenOptions> options,
    TimeProvider timeProvider) : IAttendanceTokenService
{
    private const string RegistrationIdClaim = "rid";
    private const string UserIdClaim = "uid";
    private const string EventIdClaim = "eid";
    private const string WindowStartClaim = "tsw";

    private readonly AttendanceTokenOptions _options = options.Value;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly JwtSecurityTokenHandler _tokenHandler = new();

    public AttendanceTokenIssueResult IssueToken(Guid registrationId, Guid userId, Guid eventId)
    {
        var now = _timeProvider.GetUtcNow();
        var windowStartsAtUtc = GetWindowStart(now);
        var expiresAtUtc = windowStartsAtUtc.AddSeconds(_options.TimeWindowSeconds);

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims:
            [
                new Claim(RegistrationIdClaim, registrationId.ToString()),
                new Claim(UserIdClaim, userId.ToString()),
                new Claim(EventIdClaim, eventId.ToString()),
                new Claim(WindowStartClaim, windowStartsAtUtc.ToUnixTimeSeconds().ToString())
            ],
            notBefore: windowStartsAtUtc.UtcDateTime,
            expires: windowStartsAtUtc.AddSeconds(_options.AllowedClockDriftSeconds).UtcDateTime,
            signingCredentials: new SigningCredentials(GetSigningKey(), SecurityAlgorithms.HmacSha256));

        return new AttendanceTokenIssueResult(
            _tokenHandler.WriteToken(token),
            now,
            expiresAtUtc,
            _options.TimeWindowSeconds);
    }

    public AttendanceTokenValidationResult ValidateToken(string payload)
    {
        if (string.IsNullOrWhiteSpace(payload))
        {
            return new AttendanceTokenValidationResult(false, "Ticket payload is missing.", null);
        }

        try
        {
            var principal = _tokenHandler.ValidateToken(
                payload,
                new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = _options.Issuer,
                    ValidateAudience = true,
                    ValidAudience = _options.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = GetSigningKey(),
                    ValidateLifetime = false,
                    ClockSkew = TimeSpan.Zero
                },
                out _);

            var registrationIdValue = principal.FindFirstValue(RegistrationIdClaim);
            var userIdValue = principal.FindFirstValue(UserIdClaim);
            var eventIdValue = principal.FindFirstValue(EventIdClaim);
            var windowStartValue = principal.FindFirstValue(WindowStartClaim);

            if (!Guid.TryParse(registrationIdValue, out var registrationId)
                || !Guid.TryParse(userIdValue, out var userId)
                || !Guid.TryParse(eventIdValue, out var eventId)
                || !long.TryParse(windowStartValue, out var windowStartUnixSeconds))
            {
                return new AttendanceTokenValidationResult(false, "Ticket payload is invalid.", null);
            }

            var windowStartsAtUtc = DateTimeOffset.FromUnixTimeSeconds(windowStartUnixSeconds);
            var now = _timeProvider.GetUtcNow();
            var allowedDrift = TimeSpan.FromSeconds(_options.AllowedClockDriftSeconds);
            if (now < windowStartsAtUtc.Subtract(allowedDrift)
                || now > windowStartsAtUtc.AddSeconds(_options.TimeWindowSeconds).Add(allowedDrift))
            {
                return new AttendanceTokenValidationResult(false, "Ticket token expired.", null);
            }

            return new AttendanceTokenValidationResult(
                true,
                null,
                new AttendanceTokenClaims(
                    registrationId,
                    userId,
                    eventId,
                    windowStartsAtUtc,
                    windowStartsAtUtc.AddSeconds(_options.TimeWindowSeconds)));
        }
        catch (Exception)
        {
            return new AttendanceTokenValidationResult(false, "Ticket payload is invalid.", null);
        }
    }

    private SymmetricSecurityKey GetSigningKey()
    {
        return new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
    }

    private DateTimeOffset GetWindowStart(DateTimeOffset timestamp)
    {
        var timeWindowSeconds = _options.TimeWindowSeconds;
        var unixSeconds = timestamp.ToUnixTimeSeconds();
        var windowUnixSeconds = unixSeconds - (unixSeconds % timeWindowSeconds);
        return DateTimeOffset.FromUnixTimeSeconds(windowUnixSeconds);
    }
}
