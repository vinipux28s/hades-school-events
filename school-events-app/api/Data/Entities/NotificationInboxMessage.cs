using api.Data.Enums;

namespace api.Data.Entities;

public sealed class NotificationInboxMessage
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public Guid? JobId { get; set; }

    public NotificationJobType Type { get; set; }

    public string Subject { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    public string PayloadJson { get; set; } = "{}";

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? ReadAtUtc { get; set; }

    public User User { get; set; } = null!;

    public NotificationJob? Job { get; set; }
}
