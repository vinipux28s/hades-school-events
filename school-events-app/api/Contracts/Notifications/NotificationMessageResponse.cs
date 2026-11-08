using System.Text.Json;
using api.Data.Entities;
using api.Data.Enums;

namespace api.Contracts.Notifications;

public sealed record NotificationMessageResponse(
    Guid Id,
    Guid? JobId,
    NotificationJobType Type,
    string Subject,
    string Body,
    JsonElement Payload,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? ReadAtUtc)
{
    public static NotificationMessageResponse FromEntity(NotificationInboxMessage message)
    {
        using var document = JsonDocument.Parse(message.PayloadJson);
        return new NotificationMessageResponse(
            message.Id,
            message.JobId,
            message.Type,
            message.Subject,
            message.Body,
            document.RootElement.Clone(),
            message.CreatedAtUtc,
            message.ReadAtUtc);
    }
}
