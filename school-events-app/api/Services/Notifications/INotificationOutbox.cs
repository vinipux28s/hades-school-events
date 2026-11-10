using api.Data.Entities;

namespace api.Services.Notifications;

public interface INotificationOutbox
{
    Task<NotificationJob> EnqueueAsync(OutboxNotificationRequest request, CancellationToken cancellationToken);

    Task<IReadOnlyList<NotificationJob>> EnqueueManyAsync(
        IEnumerable<OutboxNotificationRequest> requests,
        CancellationToken cancellationToken);

    Task SignalInsertedJobsAsync(IEnumerable<Guid> jobIds, CancellationToken cancellationToken);
}
