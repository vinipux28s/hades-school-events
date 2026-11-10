using api.Data.Enums;

namespace api.Services.Notifications;

public sealed record OutboxNotificationRequest(
    NotificationJobType Type,
    string Subject,
    string Body,
    string IdempotencyKey,
    Guid? UserId = null,
    Guid? EventId = null,
    Guid? BookingId = null,
    object? Payload = null,
    DateTimeOffset? ProcessAfterUtc = null);
