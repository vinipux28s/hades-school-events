namespace api.Services.Attendance;

public sealed record AttendanceTokenIssueResult(
    string Payload,
    DateTimeOffset GeneratedAtUtc,
    DateTimeOffset ExpiresAtUtc,
    int RefreshIntervalSeconds);

public sealed record AttendanceTokenClaims(
    Guid RegistrationId,
    Guid UserId,
    Guid EventId,
    DateTimeOffset WindowStartsAtUtc,
    DateTimeOffset WindowExpiresAtUtc);

public sealed record AttendanceTokenValidationResult(
    bool IsValid,
    string? Error,
    AttendanceTokenClaims? Claims);
