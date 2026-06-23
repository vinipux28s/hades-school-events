using System.Text.Json;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;

namespace api.Services.Notifications;

public sealed class NotificationOutbox(SchoolEventsDbContext dbContext, TimeProvider timeProvider) : INotificationOutbox
{
    private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web);
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;

    public async Task<NotificationJob> EnqueueAsync(
        OutboxNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        var existingJob = await _dbContext.NotificationJobs
            .FirstOrDefaultAsync(job => job.IdempotencyKey == request.IdempotencyKey, cancellationToken);

        if (existingJob is not null)
        {
            return existingJob;
        }

        var payload = EnrichPayload(request);
        var job = new NotificationJob
        {
            Id = Guid.NewGuid(),
            Type = request.Type,
            UserId = request.UserId,
            EventId = request.EventId,
            BookingId = request.BookingId,
            Subject = request.Subject.Trim(),
            Body = request.Body.Trim(),
            PayloadJson = JsonSerializer.Serialize(payload, PayloadJsonOptions),
            IdempotencyKey = request.IdempotencyKey.Trim(),
            ProcessAfterUtc = request.ProcessAfterUtc ?? now,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Status = NotificationJobStatus.Pending
        };

        _dbContext.NotificationJobs.Add(job);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return job;
    }

    public async Task EnqueueManyAsync(
        IEnumerable<OutboxNotificationRequest> requests,
        CancellationToken cancellationToken)
    {
        foreach (var request in requests)
        {
            await EnqueueAsync(request, cancellationToken);
        }
    }

    private static object EnrichPayload(OutboxNotificationRequest request)
    {
        return new
        {
            type = request.Type.ToString(),
            icon = NotificationMetadata.IconFor(request.Type),
            userId = request.UserId,
            eventId = request.EventId,
            bookingId = request.BookingId,
            data = request.Payload ?? new { }
        };
    }
}
