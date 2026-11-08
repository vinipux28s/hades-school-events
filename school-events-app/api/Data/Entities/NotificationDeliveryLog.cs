using api.Data.Enums;

namespace api.Data.Entities;

public sealed class NotificationDeliveryLog
{
    public Guid Id { get; set; }

    public Guid JobId { get; set; }

    public Guid UserId { get; set; }

    public NotificationChannel Channel { get; set; }

    public string Subject { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    public DateTimeOffset DeliveredAtUtc { get; set; }

    public NotificationJob Job { get; set; } = null!;

    public User User { get; set; } = null!;
}
