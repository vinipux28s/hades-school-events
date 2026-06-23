using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace worker;

public sealed class Worker(
    ILogger<Worker> logger,
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    TimeProvider timeProvider) : BackgroundService
{
    private static readonly TimeSpan SweepInterval = TimeSpan.FromSeconds(30);
    private readonly string? _connectionString = configuration.GetConnectionString("DefaultConnection");
    private readonly SemaphoreSlim _processLock = new(1, 1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (string.IsNullOrWhiteSpace(_connectionString))
        {
            logger.LogError("DefaultConnection is not configured. Notification worker cannot start.");
            return;
        }

        logger.LogInformation("Notification worker started.");
        await Task.WhenAll(
            ListenForOutboxNotificationsAsync(stoppingToken),
            RunPendingJobSweepAsync(stoppingToken));
    }

    private async Task ListenForOutboxNotificationsAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var connection = new NpgsqlConnection(_connectionString);
                await connection.OpenAsync(stoppingToken);

                await using (var command = new NpgsqlCommand("LISTEN notification_job_inserted;", connection))
                {
                    await command.ExecuteNonQueryAsync(stoppingToken);
                }

                connection.Notification += (_, args) =>
                {
                    logger.LogDebug("Received database notification {Channel}: {Payload}", args.Channel, args.Payload);
                    _ = Task.Run(() => ProcessPendingOutboxJobsAsync(stoppingToken), stoppingToken);
                };

                while (!stoppingToken.IsCancellationRequested)
                {
                    await connection.WaitAsync(stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                logger.LogWarning(exception, "PostgreSQL LISTEN connection failed. Reconnecting after delay.");
                await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
            }
        }
    }

    private async Task RunPendingJobSweepAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await ProcessPendingOutboxJobsAsync(stoppingToken);
            await Task.Delay(SweepInterval, stoppingToken);
        }
    }

    private async Task ProcessPendingOutboxJobsAsync(CancellationToken cancellationToken)
    {
        if (!await _processLock.WaitAsync(0, cancellationToken))
        {
            return;
        }

        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
            var now = timeProvider.GetUtcNow();
            var jobs = await dbContext.NotificationJobs
                .Where(job => job.Status == NotificationJobStatus.Pending && job.ProcessAfterUtc <= now)
                .OrderBy(job => job.CreatedAtUtc)
                .Take(50)
                .ToListAsync(cancellationToken);

            foreach (var job in jobs)
            {
                await ProcessJobAsync(dbContext, job, cancellationToken);
            }
        }
        finally
        {
            _processLock.Release();
        }
    }

    private async Task ProcessJobAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        job.Status = NotificationJobStatus.Processing;
        job.Attempts += 1;
        job.LockedAtUtc = now;
        job.UpdatedAtUtc = now;
        await dbContext.SaveChangesAsync(cancellationToken);

        try
        {
            if (job.Type == NotificationJobType.EventCancelled && job.EventId.HasValue)
            {
                await FanOutEventCancellationAsync(dbContext, job, cancellationToken);
            }
            else if (job.UserId.HasValue)
            {
                await DeliverToUserAsync(dbContext, job, job.UserId.Value, cancellationToken);
            }
            else
            {
                logger.LogWarning("Notification job {JobId} has no recipient or fan-out target.", job.Id);
            }

            job.Status = NotificationJobStatus.Sent;
            job.ProcessedAtUtc = timeProvider.GetUtcNow();
            job.UpdatedAtUtc = job.ProcessedAtUtc.Value;
            job.LastError = null;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Notification job {JobId} failed.", job.Id);
            job.Status = job.Attempts >= job.MaxAttempts
                ? NotificationJobStatus.Failed
                : NotificationJobStatus.Pending;
            job.LastError = exception.Message;
            job.ProcessAfterUtc = timeProvider.GetUtcNow().AddMinutes(Math.Min(job.Attempts * 2, 30));
            job.UpdatedAtUtc = timeProvider.GetUtcNow();
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task FanOutEventCancellationAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        CancellationToken cancellationToken)
    {
        var recipientIds = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == job.EventId
                && (booking.Status == BookingStatus.Confirmed || booking.Status == BookingStatus.Waitlisted))
            .Select(booking => booking.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (job.UserId.HasValue)
        {
            recipientIds.Add(job.UserId.Value);
        }

        foreach (var recipientId in recipientIds.Distinct())
        {
            await DeliverToUserAsync(dbContext, job, recipientId, cancellationToken);
        }
    }

    private async Task DeliverToUserAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        Guid userId,
        CancellationToken cancellationToken)
    {
        var preference = await GetOrCreatePreferenceAsync(dbContext, userId, cancellationToken);
        var forceSecurityNotice = job.Type == NotificationJobType.UserRoleDemoted;

        if (preference.EmailEnabled)
        {
            await AddDeliveryLogAsync(dbContext, job, userId, NotificationChannel.Email, cancellationToken);
        }

        if (forceSecurityNotice || preference.PushEnabled)
        {
            var alreadyQueued = await dbContext.NotificationInboxMessages.AnyAsync(
                message => message.JobId == job.Id && message.UserId == userId,
                cancellationToken);

            if (!alreadyQueued)
            {
                dbContext.NotificationInboxMessages.Add(new NotificationInboxMessage
                {
                    Id = Guid.NewGuid(),
                    UserId = userId,
                    JobId = job.Id,
                    Type = job.Type,
                    Subject = job.Subject,
                    Body = job.Body,
                    PayloadJson = job.PayloadJson,
                    CreatedAtUtc = timeProvider.GetUtcNow()
                });
            }

            await AddDeliveryLogAsync(dbContext, job, userId, NotificationChannel.InApp, cancellationToken);
            await AddDeliveryLogAsync(dbContext, job, userId, NotificationChannel.Push, cancellationToken);
        }
    }

    private async Task AddDeliveryLogAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        Guid userId,
        NotificationChannel channel,
        CancellationToken cancellationToken)
    {
        var exists = await dbContext.NotificationDeliveryLogs.AnyAsync(
            log => log.JobId == job.Id && log.UserId == userId && log.Channel == channel,
            cancellationToken);

        if (exists)
        {
            return;
        }

        dbContext.NotificationDeliveryLogs.Add(new NotificationDeliveryLog
        {
            Id = Guid.NewGuid(),
            JobId = job.Id,
            UserId = userId,
            Channel = channel,
            Subject = job.Subject,
            Body = job.Body,
            DeliveredAtUtc = timeProvider.GetUtcNow()
        });
    }

    private async Task<UserNotificationPreference> GetOrCreatePreferenceAsync(
        SchoolEventsDbContext dbContext,
        Guid userId,
        CancellationToken cancellationToken)
    {
        var preference = await dbContext.UserNotificationPreferences
            .FirstOrDefaultAsync(entry => entry.UserId == userId, cancellationToken);

        if (preference is not null)
        {
            return preference;
        }

        preference = new UserNotificationPreference
        {
            UserId = userId,
            LastStatsSentAtUtc = timeProvider.GetUtcNow()
        };
        dbContext.UserNotificationPreferences.Add(preference);
        return preference;
    }
}
