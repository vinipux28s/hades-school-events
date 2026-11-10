using System.Text.Json;
using System.Threading.Channels;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Services.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using shared.Realtime;
using StackExchange.Redis;

namespace worker;

public sealed class Worker(
    ILogger<Worker> logger,
    IServiceScopeFactory scopeFactory,
    IEmailSender emailSender,
    IConfiguration configuration,
    IOptionsMonitor<AppOptions> appOptions,
    TimeProvider timeProvider,
    IConnectionMultiplexer? redisConnection = null) : BackgroundService
{
    private const int PendingJobBatchSize = 50;
    private const string OutboxInsertedChannel = "outbox_inserted";
    private const string LegacyNotificationJobInsertedChannel = "notification_job_inserted";
    private static readonly TimeSpan RecoverySweepInterval = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan ReminderInterval = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan ReminderLookaheadWindow = TimeSpan.FromHours(24);
    private static readonly TimeSpan OrganizerStatsInterval = TimeSpan.FromHours(1);
    private static readonly TimeSpan StaleProcessingWindow = TimeSpan.FromMinutes(10);
    private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly string[] OutboxListenChannels = new[]
    {
        OutboxInsertedChannel,
        LegacyNotificationJobInsertedChannel
    };
    private readonly string? _connectionString = configuration.GetConnectionString("DefaultConnection");
    private readonly SemaphoreSlim _processLock = new(1, 1);
    private readonly IEmailSender _emailSender = emailSender;
    private readonly IOptionsMonitor<AppOptions> _appOptions = appOptions;
    private readonly Channel<bool> _pendingJobSignals = Channel.CreateBounded<bool>(new BoundedChannelOptions(1)
    {
        SingleReader = true,
        SingleWriter = false,
        FullMode = BoundedChannelFullMode.DropOldest
    });
    private readonly ISubscriber? _redisSubscriber = redisConnection?.GetSubscriber();

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (string.IsNullOrWhiteSpace(_connectionString))
        {
            logger.LogError("DefaultConnection is not configured. Notification worker cannot start.");
            return;
        }

        logger.LogInformation("Notification worker started.");
        SignalPendingJobProcessing();
        var listenTask = Task.Factory.StartNew(
            () => ListenForOutboxNotificationsAsync(stoppingToken),
            stoppingToken,
            TaskCreationOptions.LongRunning,
            TaskScheduler.Default).Unwrap();
        await Task.WhenAll(
            listenTask,
            RunPendingJobPumpAsync(stoppingToken),
            RunRecoverySweepAsync(stoppingToken),
            RunReminderSweepAsync(stoppingToken),
            RunOrganizerStatsSweepAsync(stoppingToken));
    }

    private async Task ListenForOutboxNotificationsAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var connection = new NpgsqlConnection(_connectionString);
                await connection.OpenAsync(stoppingToken);

                foreach (var channelName in OutboxListenChannels)
                {
                    await using var command = new NpgsqlCommand($"LISTEN {channelName};", connection);
                    await command.ExecuteNonQueryAsync(stoppingToken);
                }

                connection.Notification += (_, args) =>
                {
                    logger.LogInformation(
                        "PostgreSQL wake-up trigger received on channel {Channel}. Notification job row signature {RowSignature}",
                        args.Channel,
                        args.Payload);
                    if (args.Channel == OutboxInsertedChannel
                        || args.Channel == LegacyNotificationJobInsertedChannel)
                    {
                        SignalPendingJobProcessing();
                    }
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

    private async Task RunPendingJobPumpAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await _pendingJobSignals.Reader.ReadAsync(stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                var processedCount = await ProcessPendingOutboxJobsAsync(stoppingToken);
                var sawAdditionalSignal = false;
                while (_pendingJobSignals.Reader.TryRead(out _))
                {
                    sawAdditionalSignal = true;
                }

                if (processedCount < PendingJobBatchSize && !sawAdditionalSignal)
                {
                    break;
                }
            }
        }
    }

    private async Task RunRecoverySweepAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(RecoverySweepInterval, stoppingToken);
            SignalPendingJobProcessing();
        }
    }

    private void SignalPendingJobProcessing()
    {
        _pendingJobSignals.Writer.TryWrite(true);
    }

    private async Task RunReminderSweepAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await EnqueueDueEventRemindersAsync(stoppingToken);
            await Task.Delay(ReminderInterval, stoppingToken);
        }
    }

    private async Task EnqueueDueEventRemindersAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
        var now = timeProvider.GetUtcNow();
        var windowEnd = now.Add(ReminderLookaheadWindow);

        var candidates = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.Status == BookingStatus.Confirmed
                && booking.Event.Status == EventStatus.Published
                && booking.Event.StartsAtUtc > now
                && booking.Event.StartsAtUtc <= windowEnd)
            .OrderBy(booking => booking.Event.StartsAtUtc)
            .Select(booking => new
            {
                booking.Id,
                booking.UserId,
                booking.EventId,
                booking.Event.Title,
                booking.Event.StartsAtUtc,
                booking.Event.Location
            })
            .ToListAsync(cancellationToken);

        foreach (var candidate in candidates)
        {
            var preference = await GetOrCreatePreferenceAsync(dbContext, candidate.UserId, cancellationToken);
            var timeUntilStart = candidate.StartsAtUtc - now;

            // Send only the tightest matching reminder tier (e.g. 2h, not 24h + 2h together).
            var reminderHours = preference.ReminderHoursBefore
                .Where(hours => timeUntilStart <= TimeSpan.FromHours(hours) && timeUntilStart > TimeSpan.Zero)
                .OrderBy(hours => hours)
                .FirstOrDefault();

            if (reminderHours == 0)
            {
                continue;
            }

            var idempotencyKey = $"reminder:{candidate.Id}:{reminderHours}";
                var exists = await dbContext.NotificationJobs.AnyAsync(
                    job => job.IdempotencyKey == idempotencyKey,
                    cancellationToken);

                if (exists)
                {
                    continue;
                }

                dbContext.NotificationJobs.Add(new NotificationJob
                {
                    Id = Guid.NewGuid(),
                    Type = NotificationJobType.EventReminder,
                    UserId = candidate.UserId,
                    EventId = candidate.EventId,
                    BookingId = candidate.Id,
                    Subject = $"{candidate.Title} starts in {reminderHours}h",
                    Body = $"Reminder: {candidate.Title} starts at {candidate.StartsAtUtc:yyyy-MM-dd HH:mm} UTC.",
                    IdempotencyKey = idempotencyKey,
                    PayloadJson = JsonSerializer.Serialize(
                        new
                        {
                            type = NotificationJobType.EventReminder.ToString(),
                            icon = NotificationMetadata.IconFor(NotificationJobType.EventReminder),
                            eventId = candidate.EventId,
                            bookingId = candidate.Id,
                            data = new
                            {
                                eventTitle = candidate.Title,
                                startsAtUtc = candidate.StartsAtUtc,
                                candidate.Location,
                                reminderHoursBefore = reminderHours
                            }
                        },
                        PayloadJsonOptions),
                    ProcessAfterUtc = now,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                });
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task<int> ProcessPendingOutboxJobsAsync(CancellationToken cancellationToken)
    {
        if (!await _processLock.WaitAsync(0, cancellationToken))
        {
            return 0;
        }

        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
            var now = timeProvider.GetUtcNow();
            var staleLockBeforeUtc = now.Subtract(StaleProcessingWindow);
            var jobs = await dbContext.NotificationJobs
                .Where(job =>
                    (job.Status == NotificationJobStatus.Pending && job.ProcessAfterUtc <= now)
                    || (job.Status == NotificationJobStatus.Processing
                        && job.LockedAtUtc != null
                        && job.LockedAtUtc <= staleLockBeforeUtc))
                .OrderBy(job => job.CreatedAtUtc)
                .Take(PendingJobBatchSize)
                .ToListAsync(cancellationToken);

            logger.LogDebug("Processing {Count} pending notification jobs", jobs.Count);
            foreach (var job in jobs)
            {
                logger.LogDebug("Processing job {JobId} Type={Type} Status={Status} Attempts={Attempts}", job.Id, job.Type, job.Status, job.Attempts);
                await ProcessJobAsync(dbContext, job, cancellationToken);
            }

            return jobs.Count;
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
        logger.LogDebug("ProcessJobAsync start {JobId} Type={Type} Attempts={Attempts}", job.Id, job.Type, job.Attempts);
        job.Status = NotificationJobStatus.Processing;
        job.Attempts += 1;
        job.LockedAtUtc = now;
        job.UpdatedAtUtc = now;
        await dbContext.SaveChangesAsync(cancellationToken);

        try
        {
            IReadOnlyList<(Guid UserId, UserDeliveryResult Result)> deliveryResults;
            if ((job.Type is NotificationJobType.EventCancelled or NotificationJobType.EventUpdated)
                && job.EventId.HasValue)
            {
                logger.LogDebug("Job {JobId} is an {Type} fan-out; starting fan-out to recipients.", job.Id, job.Type);
                deliveryResults = await FanOutEventNotificationAsync(
                    dbContext,
                    job,
                    includeSourceUser: job.Type == NotificationJobType.EventCancelled,
                    cancellationToken);
            }
            else if (job.UserId.HasValue)
            {
                logger.LogDebug("Job {JobId} delivering to user {UserId}", job.Id, job.UserId.Value);
                deliveryResults =
                [
                    (job.UserId.Value, await DeliverToUserAsync(dbContext, job, job.UserId.Value, cancellationToken))
                ];
            }
            else if (job.Type == NotificationJobType.CheckInOpened && job.EventId.HasValue)
            {
                logger.LogDebug("Job {JobId} is a check-in fan-out; notifying confirmed attendees.", job.Id);
                deliveryResults = await FanOutCheckInOpenedNotificationAsync(dbContext, job, cancellationToken);
            }
            else
            {
                logger.LogWarning("Notification job {JobId} has no recipient or fan-out target.", job.Id);
                deliveryResults = [];
            }

            await PublishTelemetryAsync(dbContext, job, cancellationToken);
            if (job.Type is NotificationJobType.RegistrationConfirmed or NotificationJobType.RegistrationWaitlisted
                && job.EventId.HasValue)
            {
                await EnqueueOrganizerRegistrationAlertAsync(dbContext, job, cancellationToken);
            }

            if (job.Type == NotificationJobType.RegistrationConfirmed && job.EventId.HasValue)
            {
                await EnqueueOrganizerMilestoneNotificationAsync(dbContext, job, cancellationToken);
            }

            await FinalizeDeliveryResultsAsync(dbContext, job, deliveryResults, cancellationToken);
            logger.LogInformation("Notification job {JobId} sent successfully in {Attempts} attempts", job.Id, job.Attempts);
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
            logger.LogWarning("Job {JobId} scheduled for retry at {RetryAt} status {Status}", job.Id, job.ProcessAfterUtc, job.Status);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task FinalizeDeliveryResultsAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        IReadOnlyList<(Guid UserId, UserDeliveryResult Result)> deliveryResults,
        CancellationToken cancellationToken)
    {
        var emailFailures = deliveryResults
            .Where(entry => entry.Result.EmailDeliveryRequired && !entry.Result.EmailDelivered)
            .ToList();

        if (emailFailures.Count == 0)
        {
            job.Status = NotificationJobStatus.Sent;
            job.ProcessedAtUtc = timeProvider.GetUtcNow();
            job.UpdatedAtUtc = job.ProcessedAtUtc.Value;
            job.LastError = null;
            return;
        }

        var inAppFailures = deliveryResults
            .Where(entry => entry.Result.InAppDeliveryRequired && !entry.Result.InAppDelivered)
            .ToList();

        if (inAppFailures.Count > 0)
        {
            throw new InvalidOperationException(
                $"In-app delivery failed for {inAppFailures.Count} recipient(s) on job {job.Id}.");
        }

        var emailOnlyFailures = emailFailures
            .Where(entry => !entry.Result.InAppDeliveryRequired)
            .ToList();

        if (emailOnlyFailures.Count == deliveryResults.Count && deliveryResults.Count > 0)
        {
            var failure = emailOnlyFailures[0].Result;
            job.Status = job.Attempts >= job.MaxAttempts
                ? NotificationJobStatus.Failed
                : NotificationJobStatus.Pending;
            job.LastError = failure.EmailError ?? "Email delivery failed.";
            job.ProcessAfterUtc = timeProvider.GetUtcNow().AddMinutes(Math.Min(job.Attempts * 2, 30));
            job.UpdatedAtUtc = timeProvider.GetUtcNow();
            logger.LogWarning(
                "Job {JobId} scheduled for email retry at {RetryAt} status {Status}",
                job.Id,
                job.ProcessAfterUtc,
                job.Status);
            return;
        }

        foreach (var (userId, _) in emailFailures)
        {
            await EnqueueEmailRetryAsync(dbContext, job, userId, cancellationToken);
        }

        job.Status = NotificationJobStatus.Sent;
        job.ProcessedAtUtc = timeProvider.GetUtcNow();
        job.UpdatedAtUtc = job.ProcessedAtUtc.Value;
        job.LastError = emailFailures.Count == 1
            ? emailFailures[0].Result.EmailError ?? "Email delivery failed; in-app notification succeeded."
            : $"Email delivery failed for {emailFailures.Count} recipient(s); in-app notifications succeeded.";
        logger.LogWarning(
            "Email delivery failed for job {JobId}, but in-app notification succeeded. Queued {RetryCount} email retry job(s).",
            job.Id,
            emailFailures.Count);
    }

    private async Task EnqueueEmailRetryAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob sourceJob,
        Guid userId,
        CancellationToken cancellationToken)
    {
        var idempotencyKey = $"email-retry:{sourceJob.Id}:{userId}";
        var exists = await dbContext.NotificationJobs.AnyAsync(
            job => job.IdempotencyKey == idempotencyKey,
            cancellationToken);

        if (exists)
        {
            return;
        }

        var now = timeProvider.GetUtcNow();
        dbContext.NotificationJobs.Add(new NotificationJob
        {
            Id = Guid.NewGuid(),
            Type = sourceJob.Type,
            UserId = userId,
            EventId = sourceJob.EventId,
            BookingId = sourceJob.BookingId,
            Subject = sourceJob.Subject,
            Body = sourceJob.Body,
            PayloadJson = sourceJob.PayloadJson,
            IdempotencyKey = idempotencyKey,
            Attempts = 0,
            MaxAttempts = 3,
            ProcessAfterUtc = now.AddMinutes(Math.Min(sourceJob.Attempts * 2, 30)),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        });
        await dbContext.SaveChangesAsync(cancellationToken);
        logger.LogInformation(
            "Queued email-only retry job for source job {SourceJobId} and user {UserId}.",
            sourceJob.Id,
            userId);
    }

    private static bool TryGetEmailRetrySourceJobId(NotificationJob job, out Guid sourceJobId)
    {
        const string prefix = "email-retry:";
        if (!job.IdempotencyKey.StartsWith(prefix, StringComparison.Ordinal))
        {
            sourceJobId = default;
            return false;
        }

        var segments = job.IdempotencyKey.Split(':', 3, StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length >= 2
            && string.Equals(segments[0], "email-retry", StringComparison.Ordinal)
            && Guid.TryParse(segments[1], out sourceJobId))
        {
            return true;
        }

        sourceJobId = default;
        return false;
    }

    private async Task RunOrganizerStatsSweepAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await EnqueueOrganizerStatsDigestsAsync(stoppingToken);
            await Task.Delay(OrganizerStatsInterval, stoppingToken);
        }
    }

    private async Task EnqueueOrganizerRegistrationAlertAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob sourceJob,
        CancellationToken cancellationToken)
    {
        if (!sourceJob.EventId.HasValue || !sourceJob.BookingId.HasValue)
        {
            return;
        }

        var registration = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.Id == sourceJob.BookingId.Value)
            .Select(booking => new
            {
                booking.Id,
                booking.EventId,
                booking.Status,
                StudentId = booking.UserId,
                StudentName = booking.User.DisplayName,
                StudentEmail = booking.User.Email,
                EventTitle = booking.Event.Title,
                OrganizerId = booking.Event.OrganizerId
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (registration is null)
        {
            logger.LogWarning(
                "Organizer registration alert source booking {BookingId} for job {JobId} was not found.",
                sourceJob.BookingId,
                sourceJob.Id);
            return;
        }

        var confirmedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == registration.EventId && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var waitlistCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == registration.EventId && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);
        var joinedWaitlist = registration.Status == BookingStatus.Waitlisted;
        var idempotencyKey = $"organizer:{registration.EventId}:registration-alert:{registration.Id}:{registration.Status}";
        var exists = await dbContext.NotificationJobs.AnyAsync(
            job => job.IdempotencyKey == idempotencyKey,
            cancellationToken);

        if (exists)
        {
            return;
        }

        dbContext.NotificationJobs.Add(CreateOrganizerJob(
            NotificationJobType.OrganizerRegistrationAlert,
            registration.OrganizerId,
            registration.EventId,
            idempotencyKey,
            $"New registration for {registration.EventTitle}",
            joinedWaitlist
                ? $"{registration.StudentName} joined the waitlist for {registration.EventTitle}."
                : $"{registration.StudentName} registered for {registration.EventTitle}.",
            new
            {
                eventTitle = registration.EventTitle,
                studentUserId = registration.StudentId,
                studentName = registration.StudentName,
                studentEmail = registration.StudentEmail,
                registrationStatus = registration.Status.ToString(),
                confirmedCount,
                waitlistCount
            },
            registration.Id));
    }

    private async Task EnqueueOrganizerMilestoneNotificationAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob sourceJob,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await dbContext.Events
            .AsNoTracking()
            .Where(currentEvent => currentEvent.Id == sourceJob.EventId)
            .Select(currentEvent => new
            {
                currentEvent.Id,
                currentEvent.Title,
                currentEvent.OrganizerId
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (schoolEvent is null)
        {
            return;
        }

        var preference = await GetOrCreatePreferenceAsync(dbContext, schoolEvent.OrganizerId, cancellationToken);
        var confirmedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Confirmed,
            cancellationToken);

        var shouldNotify = preference.OrganizerStatsFrequency switch
        {
            OrganizerStatsFrequency.Batch10 => confirmedCount > 0 && confirmedCount % 10 == 0,
            OrganizerStatsFrequency.Batch100 => confirmedCount > 0 && confirmedCount % 100 == 0,
            _ => false
        };

        if (!shouldNotify)
        {
            return;
        }

        var idempotencyKey = $"organizer:{schoolEvent.Id}:milestone:{confirmedCount}";
        var exists = await dbContext.NotificationJobs.AnyAsync(
            job => job.IdempotencyKey == idempotencyKey,
            cancellationToken);

        if (exists)
        {
            return;
        }

        dbContext.NotificationJobs.Add(CreateOrganizerJob(
            NotificationJobType.OrganizerMilestone,
            schoolEvent.OrganizerId,
            schoolEvent.Id,
            idempotencyKey,
            $"{schoolEvent.Title} has {confirmedCount} confirmed registrations",
            $"Registration total for {schoolEvent.Title}: {confirmedCount}.",
            new
            {
                eventTitle = schoolEvent.Title,
                confirmedCount,
                frequency = preference.OrganizerStatsFrequency.ToString()
            }));
    }

    private async Task EnqueueOrganizerStatsDigestsAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
        var now = timeProvider.GetUtcNow();
        var dueBeforeUtc = now.AddHours(-2);
        var duePreferences = await dbContext.UserNotificationPreferences
            .Where(preference => preference.OrganizerStatsFrequency == OrganizerStatsFrequency.Hourly2
                && preference.LastStatsSentAtUtc <= dueBeforeUtc)
            .ToListAsync(cancellationToken);

        foreach (var preference in duePreferences)
        {
            var newRegistrationCount = await dbContext.Bookings.CountAsync(
                booking => booking.Status == BookingStatus.Confirmed
                    && booking.CreatedAtUtc > preference.LastStatsSentAtUtc
                    && booking.CreatedAtUtc <= now
                    && booking.Event.OrganizerId == preference.UserId,
                cancellationToken);

            if (newRegistrationCount > 0)
            {
                var idempotencyKey = $"organizer:{preference.UserId}:digest:{now.ToUnixTimeSeconds() / 7200}";
                var exists = await dbContext.NotificationJobs.AnyAsync(
                    job => job.IdempotencyKey == idempotencyKey,
                    cancellationToken);

                if (!exists)
                {
                    dbContext.NotificationJobs.Add(CreateOrganizerJob(
                        NotificationJobType.OrganizerStatsDigest,
                        preference.UserId,
                        null,
                        idempotencyKey,
                        "Registration digest",
                        $"{newRegistrationCount} new confirmed registrations arrived in the last 2 hours.",
                        new
                        {
                            newRegistrationCount,
                            windowStartedAtUtc = preference.LastStatsSentAtUtc,
                            windowEndedAtUtc = now
                        }));
                }
            }

            preference.LastStatsSentAtUtc = now;
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private NotificationJob CreateOrganizerJob(
        NotificationJobType type,
        Guid organizerId,
        Guid? eventId,
        string idempotencyKey,
        string subject,
        string body,
        object payload,
        Guid? bookingId = null)
    {
        var now = timeProvider.GetUtcNow();
        return new NotificationJob
        {
            Id = Guid.NewGuid(),
            Type = type,
            UserId = organizerId,
            EventId = eventId,
            BookingId = bookingId,
            Subject = subject,
            Body = body,
            IdempotencyKey = idempotencyKey,
            PayloadJson = JsonSerializer.Serialize(
                new
                {
                    type = type.ToString(),
                    icon = NotificationMetadata.IconFor(type),
                    userId = organizerId,
                    eventId,
                    bookingId,
                    data = payload
                },
                PayloadJsonOptions),
            ProcessAfterUtc = now,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
    }

    private async Task<IReadOnlyList<(Guid UserId, UserDeliveryResult Result)>> FanOutEventNotificationAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        bool includeSourceUser,
        CancellationToken cancellationToken)
    {
        var recipientIds = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == job.EventId
                && (booking.Status == BookingStatus.Confirmed || booking.Status == BookingStatus.Waitlisted))
            .Select(booking => booking.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (includeSourceUser && job.UserId.HasValue)
        {
            recipientIds.Add(job.UserId.Value);
        }

        var results = new List<(Guid UserId, UserDeliveryResult Result)>();
        foreach (var recipientId in recipientIds.Distinct())
        {
            results.Add((recipientId, await DeliverToUserAsync(dbContext, job, recipientId, cancellationToken)));
        }

        return results;
    }

    private async Task<IReadOnlyList<(Guid UserId, UserDeliveryResult Result)>> FanOutCheckInOpenedNotificationAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        CancellationToken cancellationToken)
    {
        var recipientIds = await dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == job.EventId && booking.Status == BookingStatus.Confirmed)
            .Select(booking => booking.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var results = new List<(Guid UserId, UserDeliveryResult Result)>();
        foreach (var recipientId in recipientIds)
        {
            results.Add((recipientId, await DeliverToUserAsync(dbContext, job, recipientId, cancellationToken)));
        }

        return results;
    }

    private async Task<UserDeliveryResult> DeliverToUserAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        Guid userId,
        CancellationToken cancellationToken)
    {
        logger.LogDebug("DeliverToUserAsync: job {JobId} to user {UserId} type {Type}", job.Id, userId, job.Type);
        var isEmailRetry = TryGetEmailRetrySourceJobId(job, out var sourceJobId);
        var preference = await GetOrCreatePreferenceAsync(dbContext, userId, cancellationToken);
        var isRoleChangeNotice = job.Type is NotificationJobType.UserRoleUpdated or NotificationJobType.UserRoleDemoted;
        var forceEmailDelivery = ShouldForceEmail(job.Type);
        var forceInAppDelivery = ShouldForceInApp(job.Type);
        var sendEmail = isEmailRetry
            || forceEmailDelivery
            || (ShouldSendEmail(job.Type) && preference.EmailEnabled)
            || (isRoleChangeNotice && preference.RoleChangeNotifications && preference.EmailEnabled);
        var deliverInApp = !isEmailRetry
            && (forceInAppDelivery
                || preference.PushEnabled
                || (isRoleChangeNotice && preference.RoleChangeNotifications));

        NotificationInboxMessage? inboxMessage = null;
        if (sendEmail || deliverInApp)
        {
            if (isEmailRetry)
            {
                inboxMessage = await dbContext.NotificationInboxMessages
                    .FirstOrDefaultAsync(
                        message => message.JobId == sourceJobId && message.UserId == userId,
                        cancellationToken)
                    ?? throw new InvalidOperationException(
                        $"Inbox message for email retry job {job.Id} and user {userId} was not found.");
            }
            else
            {
                inboxMessage = await EnsureInboxMessageAsync(dbContext, job, userId, cancellationToken);
            }
        }

        var inAppDelivered = false;
        if (deliverInApp)
        {
            var inAppAlreadyLogged = await HasDeliveryLogAsync(
                dbContext,
                isEmailRetry ? sourceJobId : job.Id,
                userId,
                NotificationChannel.InApp,
                cancellationToken);

            if (!inAppAlreadyLogged)
            {
                await PublishUserNotificationAsync(userId, inboxMessage!, cancellationToken);
                await AddDeliveryLogAsync(dbContext, job, userId, NotificationChannel.InApp, cancellationToken);
                await AddDeliveryLogAsync(dbContext, job, userId, NotificationChannel.Push, cancellationToken);
                await dbContext.SaveChangesAsync(cancellationToken);
                logger.LogInformation("In-app delivery completed for job {JobId} user {UserId}", job.Id, userId);
            }

            inAppDelivered = true;
        }

        var emailDelivered = false;
        string? emailError = null;
        if (sendEmail)
        {
            var deliveryJobId = isEmailRetry ? sourceJobId : job.Id;
            var emailAlreadyLogged = await HasDeliveryLogAsync(
                dbContext,
                deliveryJobId,
                userId,
                NotificationChannel.Email,
                cancellationToken);

            if (emailAlreadyLogged)
            {
                emailDelivered = true;
            }
            else
            {
                var recipient = await dbContext.Users
                    .AsNoTracking()
                    .FirstOrDefaultAsync(user => user.Id == userId, cancellationToken)
                    ?? throw new InvalidOperationException($"Notification recipient {userId} was not found.");

                try
                {
                    var clientBaseUrl = _appOptions.CurrentValue.ClientBaseUrl.TrimEnd('/');
                    await _emailSender.SendAsync(job, recipient, inboxMessage!.Id, clientBaseUrl, cancellationToken);
                    await AddDeliveryLogAsync(
                        dbContext,
                        job,
                        userId,
                        NotificationChannel.Email,
                        cancellationToken,
                        deliveryJobId);
                    await dbContext.SaveChangesAsync(cancellationToken);
                    emailDelivered = true;
                    logger.LogInformation(
                        "Email sent for job {JobId} to user {UserId} ({Email})",
                        job.Id,
                        userId,
                        recipient.Email);
                }
                catch (Exception exception) when (exception is IOException
                    or TimeoutException
                    or TaskCanceledException
                    or HttpRequestException)
                {
                    emailError = exception.Message;
                    logger.LogWarning(
                        exception,
                        "Email delivery failed for job {JobId} to user {UserId}, but in-app notification succeeded.",
                        job.Id,
                        userId);
                }
            }
        }

        return new UserDeliveryResult(
            deliverInApp,
            inAppDelivered,
            sendEmail,
            emailDelivered,
            emailError);
    }

    private async Task<NotificationInboxMessage> EnsureInboxMessageAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        Guid userId,
        CancellationToken cancellationToken)
    {
        var existing = await dbContext.NotificationInboxMessages
            .FirstOrDefaultAsync(message => message.JobId == job.Id && message.UserId == userId, cancellationToken);

        if (existing is not null)
        {
            return existing;
        }

        var inboxMessage = new NotificationInboxMessage
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            JobId = job.Id,
            Type = job.Type,
            Subject = job.Subject,
            Body = job.Body,
            PayloadJson = job.PayloadJson,
            CreatedAtUtc = timeProvider.GetUtcNow()
        };
        dbContext.NotificationInboxMessages.Add(inboxMessage);
        await dbContext.SaveChangesAsync(cancellationToken);
        logger.LogInformation(
            "Persistent inbox insert completed for recipient {UserId}. MessageId={MessageId} JobId={JobId}",
            userId,
            inboxMessage.Id,
            job.Id);
        return inboxMessage;
    }

    private async Task PublishUserNotificationAsync(
        Guid userId,
        NotificationInboxMessage inboxMessage,
        CancellationToken cancellationToken)
    {
        if (_redisSubscriber is null)
        {
            logger.LogWarning("Redis is not configured. Skipping live notification publish for user {UserId}.", userId);
            return;
        }

        var payload = new
        {
            id = inboxMessage.Id,
            jobId = inboxMessage.JobId,
            type = inboxMessage.Type.ToString(),
            subject = inboxMessage.Subject,
            body = inboxMessage.Body,
            payload = JsonSerializer.Deserialize<JsonElement>(inboxMessage.PayloadJson),
            createdAtUtc = inboxMessage.CreatedAtUtc,
            readAtUtc = inboxMessage.ReadAtUtc
        };

        await PublishEnvelopeAsync(
            RealtimeChannelNames.UserNotifications(userId),
            RealtimeEventNames.Notification,
            payload,
            cancellationToken);
    }

    private async Task PublishTelemetryAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        CancellationToken cancellationToken)
    {
        if (_redisSubscriber is null || !job.EventId.HasValue)
        {
            return;
        }

        switch (job.Type)
        {
            case NotificationJobType.EventPublished:
                await PublishEventSnapshotAsync(
                    dbContext,
                    job.EventId.Value,
                    RealtimeEventNames.EventPublished,
                    cancellationToken);
                break;

            case NotificationJobType.EventUpdated:
                await PublishEventSnapshotAsync(
                    dbContext,
                    job.EventId.Value,
                    RealtimeEventNames.EventUpdated,
                    cancellationToken);
                break;

            case NotificationJobType.EventCancelled:
                await PublishEventSnapshotAsync(
                    dbContext,
                    job.EventId.Value,
                    RealtimeEventNames.EventCancelled,
                    cancellationToken);
                break;

            case NotificationJobType.CheckInOpened:
                await PublishEventSnapshotAsync(
                    dbContext,
                    job.EventId.Value,
                    RealtimeEventNames.EventUpdated,
                    cancellationToken);
                break;

            case NotificationJobType.RegistrationConfirmed:
            case NotificationJobType.RegistrationWaitlisted:
            case NotificationJobType.RegistrationCancelled:
            case NotificationJobType.WaitlistPromoted:
            case NotificationJobType.WaitlistPositionChanged:
            case NotificationJobType.RegistrationAttended:
            case NotificationJobType.RegistrationDemotedToWaitlist:
                await PublishEventStatsChangedAsync(dbContext, job.EventId.Value, cancellationToken);
                break;
        }
    }

    private async Task PublishEventSnapshotAsync(
        SchoolEventsDbContext dbContext,
        Guid eventId,
        string eventName,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await dbContext.Events
            .AsNoTracking()
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == eventId, cancellationToken);

        if (schoolEvent is null)
        {
            logger.LogWarning("Unable to publish realtime event snapshot. Event {EventId} was not found.", eventId);
            return;
        }

        var confirmedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var attendedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Attended,
            cancellationToken);
        var waitlistCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        var payload = new
        {
            id = schoolEvent.Id,
            organizerId = schoolEvent.OrganizerId,
            title = schoolEvent.Title,
            description = schoolEvent.Description,
            category = schoolEvent.Category,
            startsAtUtc = schoolEvent.StartsAtUtc,
            endsAtUtc = schoolEvent.EndsAtUtc,
            location = schoolEvent.Location,
            images = schoolEvent.Images
                .OrderBy(image => image.SortOrder)
                .Select(image => new
                {
                    id = image.Id,
                    url = image.Url,
                    publicId = image.PublicId,
                    displayOrder = image.SortOrder
                })
                .ToList(),
            capacity = schoolEvent.Capacity,
            confirmedCount,
            attendedCount,
            waitlistCount,
            isCheckInOpen = schoolEvent.IsCheckInOpen,
            status = schoolEvent.Status.ToString(),
            createdAtUtc = schoolEvent.CreatedAtUtc,
            updatedAtUtc = schoolEvent.UpdatedAtUtc
        };

        await PublishEnvelopeAsync(
            RealtimeChannelNames.EventsTelemetry,
            eventName,
            payload,
            cancellationToken);
    }

    private async Task PublishEventStatsChangedAsync(
        SchoolEventsDbContext dbContext,
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var confirmedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var attendedCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Attended,
            cancellationToken);
        var waitlistCount = await dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        await PublishEnvelopeAsync(
            RealtimeChannelNames.EventsTelemetry,
            RealtimeEventNames.EventStatsChanged,
            new
            {
                eventId,
                confirmedCount,
                attendedCount,
                waitlistCount
            },
            cancellationToken);
    }

    private async Task PublishEnvelopeAsync(
        string channel,
        string eventName,
        object payload,
        CancellationToken cancellationToken)
    {
        if (_redisSubscriber is null)
        {
            return;
        }

        cancellationToken.ThrowIfCancellationRequested();
        var message = JsonSerializer.Serialize(
            new
            {
                eventName,
                payload
            },
            PayloadJsonOptions);

        logger.LogTrace("Redis Pub: {Channel} Payload={Payload}", channel, message);
        await _redisSubscriber.PublishAsync(RedisChannel.Literal(channel), message);
    }

    private static bool ShouldSendEmail(NotificationJobType jobType)
    {
        return jobType is NotificationJobType.RegistrationConfirmed
            or NotificationJobType.RegistrationWaitlisted
            or NotificationJobType.WaitlistPromoted
            or NotificationJobType.OrganizerStatsDigest
            or NotificationJobType.OrganizerMilestone
            or NotificationJobType.EventReminder
            or NotificationJobType.EventUpdated
            or NotificationJobType.EventCancelled
            or NotificationJobType.CheckInOpened
            or NotificationJobType.RegistrationAttended
            or NotificationJobType.RegistrationDemotedToWaitlist
            or NotificationJobType.UserRegistered;
    }

    private static bool ShouldForceEmail(NotificationJobType jobType)
    {
        return jobType is NotificationJobType.EventUpdated
            or NotificationJobType.EventCancelled
            or NotificationJobType.WaitlistPromoted
            or NotificationJobType.RegistrationAttended
            or NotificationJobType.RegistrationDemotedToWaitlist;
    }

    private static bool ShouldForceInApp(NotificationJobType jobType)
    {
        return jobType is NotificationJobType.EventCancelled
            or NotificationJobType.EventUpdated
            or NotificationJobType.WaitlistPromoted
            or NotificationJobType.RegistrationAttended
            or NotificationJobType.RegistrationDemotedToWaitlist
            or NotificationJobType.CheckInOpened
            or NotificationJobType.OrganizerRegistrationAlert;
    }

    private static Task<bool> HasDeliveryLogAsync(
        SchoolEventsDbContext dbContext,
        Guid jobId,
        Guid userId,
        NotificationChannel channel,
        CancellationToken cancellationToken)
    {
        return dbContext.NotificationDeliveryLogs.AnyAsync(
            log => log.JobId == jobId && log.UserId == userId && log.Channel == channel,
            cancellationToken);
    }

    private async Task AddDeliveryLogAsync(
        SchoolEventsDbContext dbContext,
        NotificationJob job,
        Guid userId,
        NotificationChannel channel,
        CancellationToken cancellationToken,
        Guid? deliveryJobId = null)
    {
        var jobId = deliveryJobId ?? job.Id;
        var exists = await HasDeliveryLogAsync(dbContext, jobId, userId, channel, cancellationToken);

        if (exists)
        {
            return;
        }

        dbContext.NotificationDeliveryLogs.Add(new NotificationDeliveryLog
        {
            Id = Guid.NewGuid(),
            JobId = jobId,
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
            ReminderHoursBefore = [1, 2, 24],
            LastStatsSentAtUtc = timeProvider.GetUtcNow()
        };
        dbContext.UserNotificationPreferences.Add(preference);
        return preference;
    }

    private readonly record struct UserDeliveryResult(
        bool InAppDeliveryRequired,
        bool InAppDelivered,
        bool EmailDeliveryRequired,
        bool EmailDelivered,
        string? EmailError);
}
