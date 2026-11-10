using api.Data.Enums;

namespace api.Data.Entities;

public sealed class NotificationJob
{
    public Guid Id { get; set; }

    public NotificationJobType Type { get; set; }

    public NotificationJobStatus Status { get; set; } = NotificationJobStatus.Pending;

    public Guid? UserId { get; set; }

    public Guid? EventId { get; set; }

    public Guid? BookingId { get; set; }

    public string Subject { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    public string PayloadJson { get; set; } = "{}";

    public string IdempotencyKey { get; set; } = string.Empty;

    public int Attempts { get; set; }

    public int MaxAttempts { get; set; } = 5;

    public DateTimeOffset ProcessAfterUtc { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset UpdatedAtUtc { get; set; }

    public DateTimeOffset? LockedAtUtc { get; set; }

    public DateTimeOffset? ProcessedAtUtc { get; set; }

    public string? LastError { get; set; }

    public User? User { get; set; }

    public SchoolEvent? Event { get; set; }

    public Booking? Booking { get; set; }
}
