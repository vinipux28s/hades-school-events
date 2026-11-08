using System.Text.Json;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;

namespace api.Services.Notifications;

public sealed class NotificationOutbox(SchoolEventsDbContext dbContext, TimeProvider timeProvider, ILogger<NotificationOutbox> logger) : INotificationOutbox
{
    private const string OutboxInsertedSignalChannel = "outbox_inserted";
    private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web);
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ILogger<NotificationOutbox> _logger = logger;

    public async Task<NotificationJob> EnqueueAsync(
        OutboxNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var job = await StageJobAsync(request, cancellationToken);
        if (_dbContext.Database.CurrentTransaction is null)
        {
            await PersistAndSignalAsync([job], cancellationToken);
        }

        return job;
    }

    public async Task<IReadOnlyList<NotificationJob>> EnqueueManyAsync(
        IEnumerable<OutboxNotificationRequest> requests,
        CancellationToken cancellationToken)
    {
        var jobs = new List<NotificationJob>();
        foreach (var request in requests)
        {
            jobs.Add(await StageJobAsync(request, cancellationToken));
        }

        if (jobs.Count > 0 && _dbContext.Database.CurrentTransaction is null)
        {
            await PersistAndSignalAsync(jobs, cancellationToken);
        }

        return jobs;
    }

    public async Task SignalInsertedJobsAsync(IEnumerable<Guid> jobIds, CancellationToken cancellationToken)
    {
        foreach (var jobId in jobIds.Distinct())
        {
            await _dbContext.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_notify({OutboxInsertedSignalChannel}, {jobId.ToString()})",
                cancellationToken);
            _logger.LogDebug("Signaled notification worker for job {JobId}", jobId);
        }
    }

    private async Task<NotificationJob> StageJobAsync(
        OutboxNotificationRequest request,
        CancellationToken cancellationToken)
    {
        _logger.LogDebug(
            "Staging notification job: Type={Type} IdempotencyKey={Key} UserId={UserId} EventId={EventId} BookingId={BookingId}",
            request.Type,
            request.IdempotencyKey,
            request.UserId,
            request.EventId,
            request.BookingId);

        var existingJob = await _dbContext.NotificationJobs
            .FirstOrDefaultAsync(job => job.IdempotencyKey == request.IdempotencyKey, cancellationToken);

        if (existingJob is not null)
        {
            _logger.LogDebug(
                "Notification enqueue skipped existing job {JobId} for idempotency key {Key}",
                existingJob.Id,
                request.IdempotencyKey);
            return existingJob;
        }

        var now = _timeProvider.GetUtcNow();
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
        _logger.LogInformation(
            "Notification job staged {JobId} Type={Type} UserId={UserId} EventId={EventId}",
            job.Id,
            job.Type,
            job.UserId,
            job.EventId);

        return job;
    }

    private async Task PersistAndSignalAsync(IReadOnlyList<NotificationJob> jobs, CancellationToken cancellationToken)
    {
        if (jobs.Count == 0)
        {
            return;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        await SignalInsertedJobsAsync(jobs.Select(job => job.Id), cancellationToken);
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
