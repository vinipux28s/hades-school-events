using api.Data.Entities;

namespace api.Services.Notifications;

public interface INotificationOutbox
{
    Task<NotificationJob> EnqueueAsync(OutboxNotificationRequest request, CancellationToken cancellationToken);

    Task EnqueueManyAsync(IEnumerable<OutboxNotificationRequest> requests, CancellationToken cancellationToken);
}
