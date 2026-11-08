namespace api.Services.Attendance;

public interface IAttendanceTokenService
{
    AttendanceTokenIssueResult IssueToken(Guid registrationId, Guid userId, Guid eventId);

    AttendanceTokenValidationResult ValidateToken(string payload);
}
