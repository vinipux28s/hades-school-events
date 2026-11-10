using api.Data.Entities;

namespace worker;

public interface IEmailSender
{
    Task SendAsync(NotificationJob job, User recipient, Guid inboxMessageId, string clientBaseUrl, CancellationToken cancellationToken);
}
