using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using api.Contracts.Notifications;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using shared.Realtime;
using StackExchange.Redis;

namespace api.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(
    SchoolEventsDbContext dbContext,
    TimeProvider timeProvider,
    IHostApplicationLifetime applicationLifetime,
    IConnectionMultiplexer redisConnection,
    ILogger<NotificationsController> logger) : ControllerBase
{
    private static readonly JsonSerializerOptions StreamJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(180);
    private const string NotificationHistoryEventName = "notification_history";

    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly IHostApplicationLifetime _applicationLifetime = applicationLifetime;
    private readonly ISubscriber _subscriber = redisConnection.GetSubscriber();
    private readonly ILogger<NotificationsController> _logger = logger;

    [HttpGet("preferences")]
    [ProducesResponseType<NotificationPreferenceResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferenceResponse>> GetPreferences(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        _logger.LogDebug("GetPreferences requested by {UserId}", userId);
        var preference = await GetOrCreatePreferenceAsync(userId, cancellationToken);
        if (preference is null)
        {
            return Unauthorized();
        }

        return Ok(NotificationPreferenceResponse.FromEntity(preference));
    }

    [HttpPut("preferences")]
    [ProducesResponseType<NotificationPreferenceResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<NotificationPreferenceResponse>> UpdatePreferences(
        [FromBody] UpdateNotificationPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var normalizedReminderHours = request.ReminderHoursBefore
            .Where(hour => hour is >= 1 and <= 168)
            .Distinct()
            .OrderDescending()
            .ToArray();

        if (normalizedReminderHours.Length == 0)
        {
            return BadRequest("At least one reminder hour from 1 to 168 is required.");
        }

        var userId = GetAuthenticatedUserId();
        _logger.LogDebug("UpdatePreferences requested by {UserId}: Email={EmailEnabled} Push={PushEnabled} RoleChange={RoleChangeNotifications} ReminderCount={Reminders}", userId, request.EmailEnabled, request.PushEnabled, request.RoleChangeNotifications, request.ReminderHoursBefore?.Length ?? 0);
        var preference = await GetOrCreatePreferenceAsync(userId, cancellationToken);
        if (preference is null)
        {
            _logger.LogWarning("UpdatePreferences: authenticated user {UserId} not found in DB", userId);
            return Unauthorized();
        }

        preference.EmailEnabled = request.EmailEnabled;
        preference.PushEnabled = request.PushEnabled;
        preference.RoleChangeNotifications = request.RoleChangeNotifications;
        preference.ReminderHoursBefore = normalizedReminderHours;
        preference.OrganizerStatsFrequency = request.OrganizerStatsFrequency;

        await _dbContext.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Notification preferences updated for {UserId}", userId);
        return Ok(NotificationPreferenceResponse.FromEntity(preference));
    }

    [HttpGet("inbox")]
    [ProducesResponseType<IReadOnlyCollection<NotificationMessageResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyCollection<NotificationMessageResponse>>> GetInbox(
        [FromQuery] bool includeRead,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var query = _dbContext.NotificationInboxMessages
            .AsNoTracking()
            .Where(message => message.UserId == userId);

        if (!includeRead)
        {
            query = query.Where(message => message.ReadAtUtc == null);
        }

        var messages = await query
            .OrderByDescending(message => message.CreatedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        return Ok(messages.Select(NotificationMessageResponse.FromEntity).ToList());
    }

    [HttpGet("inbox/{id:guid}")]
    [ProducesResponseType<NotificationMessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<NotificationMessageResponse>> GetInboxMessage(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var message = await _dbContext.NotificationInboxMessages
            .AsNoTracking()
            .FirstOrDefaultAsync(entry => entry.Id == id && entry.UserId == userId, cancellationToken);

        if (message is null)
        {
            return NotFound();
        }

        return Ok(NotificationMessageResponse.FromEntity(message));
    }

    [HttpPost("inbox/read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllRead(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var now = _timeProvider.GetUtcNow();
        var unreadMessages = await _dbContext.NotificationInboxMessages
            .Where(message => message.UserId == userId && message.ReadAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var message in unreadMessages)
        {
            message.ReadAtUtc = now;
        }

        if (unreadMessages.Count > 0)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("Marked {Count} messages read for user {UserId}", unreadMessages.Count, userId);
        }

        return NoContent();
    }

    [HttpPost("inbox/{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        _logger.LogDebug("MarkRead called for message {MessageId} by {UserId}", id, userId);
        var message = await _dbContext.NotificationInboxMessages
            .FirstOrDefaultAsync(entry => entry.Id == id && entry.UserId == userId, cancellationToken);

        if (message is null)
        {
            _logger.LogWarning("MarkRead: message {MessageId} not found for user {UserId}", id, userId);
            return NotFound();
        }

        message.ReadAtUtc ??= _timeProvider.GetUtcNow();
        await _dbContext.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Message {MessageId} marked read for user {UserId}", id, userId);
        return NoContent();
    }

    [HttpGet("stream")]
    [Produces("text/event-stream")]
    public async Task Stream(CancellationToken cancellationToken)
    {
        using var shutdownCts = CancellationTokenSource.CreateLinkedTokenSource(
            cancellationToken,
            HttpContext.RequestAborted,
            _applicationLifetime.ApplicationStopping);
        var streamCancellationToken = shutdownCts.Token;

        var userId = GetAuthenticatedUserId();
        var userChannelName = RealtimeChannelNames.UserNotifications(userId);
        var userChannel = RedisChannel.Literal(userChannelName);
        var telemetryChannelName = RealtimeChannelNames.EventsTelemetry;
        var telemetryChannel = RedisChannel.Literal(telemetryChannelName);
        var userEmail = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
        var userRole = User.FindFirstValue(ClaimTypes.Role) ?? "unknown";
        var userAgent = Request.Headers.UserAgent.ToString();
        var protocol = HttpContext.Request.Protocol;
        var traceIdentifier = HttpContext.TraceIdentifier;
        var requestPath = HttpContext.Request.Path.ToString();
        var remoteIpAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";

        _logger.LogInformation(
            "SSE EventSource stream initializing for user {UserId} Email={Email} Role={Role} TraceId={TraceId} Protocol={Protocol} RemoteIp={RemoteIp} UserAgent={UserAgent}",
            userId,
            userEmail,
            userRole,
            traceIdentifier,
            protocol,
            remoteIpAddress,
            userAgent);
        Response.Headers.CacheControl = "no-cache";
        Response.Headers.Connection = "keep-alive";
        Response.Headers.Append("X-Accel-Buffering", "no");
        Response.ContentType = "text/event-stream";

        using var writeLock = new SemaphoreSlim(1, 1);
        using var heartbeatTimer = new PeriodicTimer(HeartbeatInterval);
        using var requestAbortedRegistration = HttpContext.RequestAborted.Register(() =>
            _logger.LogWarning(
                "SSE HttpContext.RequestAborted triggered for user {UserId}. TraceId={TraceId} Path={Path} Protocol={Protocol} RemoteIp={RemoteIp} Channels={UserChannel}|{TelemetryChannel}",
                userId,
                traceIdentifier,
                requestPath,
                protocol,
                remoteIpAddress,
                userChannelName,
                telemetryChannelName));

        Action<RedisChannel, RedisValue> userHandler = (channel, message) =>
        {
            _logger.LogInformation(
                "Redis Pub/Sub callback pulled message on channel {Channel} for user {UserId}. ByteCount={ByteCount}",
                channel.ToString(),
                userId,
                Encoding.UTF8.GetByteCount(message.ToString()));
            _ = ForwardRedisMessageAsync(userId, userChannelName, message, writeLock, streamCancellationToken);
        };
        Action<RedisChannel, RedisValue> telemetryHandler = (channel, message) =>
        {
            _logger.LogInformation(
                "Redis Pub/Sub callback pulled telemetry on channel {Channel} for user {UserId}. ByteCount={ByteCount}",
                channel.ToString(),
                userId,
                Encoding.UTF8.GetByteCount(message.ToString()));
            _ = ForwardRedisMessageAsync(userId, telemetryChannelName, message, writeLock, streamCancellationToken);
        };

        await _subscriber.SubscribeAsync(userChannel, userHandler);
        await _subscriber.SubscribeAsync(telemetryChannel, telemetryHandler);
        await WriteEventAsync("connected", new { connectedAtUtc = _timeProvider.GetUtcNow() }, writeLock, streamCancellationToken);
        await FlushUnreadMessagesAsync(userId, writeLock, streamCancellationToken);

        try
        {
            while (!streamCancellationToken.IsCancellationRequested)
            {
                if (!await heartbeatTimer.WaitForNextTickAsync(streamCancellationToken))
                {
                    break;
                }

                await WriteEventAsync("ping", new { sentAtUtc = _timeProvider.GetUtcNow() }, writeLock, streamCancellationToken);
            }
        }
        catch (OperationCanceledException) when (streamCancellationToken.IsCancellationRequested)
        {
        }
        finally
        {
            await _subscriber.UnsubscribeAsync(userChannel, userHandler);
            await _subscriber.UnsubscribeAsync(telemetryChannel, telemetryHandler);
            if (HttpContext.RequestAborted.IsCancellationRequested && !_applicationLifetime.ApplicationStopping.IsCancellationRequested)
            {
                _logger.LogWarning(
                    "SSE client connection dropped unexpectedly for user {UserId}. TraceId={TraceId} Path={Path} Protocol={Protocol} RemoteIp={RemoteIp}",
                    userId,
                    traceIdentifier,
                    requestPath,
                    protocol,
                    remoteIpAddress);
            }
            _logger.LogInformation("SSE stream closed for user {UserId}", userId);
        }
    }

    private async Task ForwardRedisMessageAsync(
        Guid userId,
        string channelName,
        RedisValue message,
        SemaphoreSlim writeLock,
        CancellationToken cancellationToken)
    {
        try
        {
            _logger.LogInformation(
                "ForwardRedisMessageAsync received payload from channel {Channel} for user {UserId}.",
                channelName,
                userId);
            if (!TryParseEnvelope(message, out var eventName, out var payloadJson))
            {
                _logger.LogWarning("Ignoring malformed realtime payload on channel {Channel} for user {UserId}.", channelName, userId);
                return;
            }

            await WriteEventAsync(eventName, payloadJson, writeLock, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Failed to forward realtime payload from Redis channel {Channel} to user {UserId}.", channelName, userId);
        }
    }

    private async Task FlushUnreadMessagesAsync(
        Guid userId,
        SemaphoreSlim writeLock,
        CancellationToken cancellationToken)
    {
        var messages = await _dbContext.NotificationInboxMessages
            .AsNoTracking()
            .Where(message => message.UserId == userId && message.ReadAtUtc == null)
            .OrderBy(message => message.CreatedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        _logger.LogDebug("FlushUnreadMessagesAsync: found {Count} unread messages for user {UserId}", messages.Count, userId);

        await WriteEventAsync(
            NotificationHistoryEventName,
            messages.Select(CreateNotificationPayload).ToList(),
            writeLock,
            cancellationToken);
    }

    private async Task<UserNotificationPreference?> GetOrCreatePreferenceAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var preference = await _dbContext.UserNotificationPreferences
            .FirstOrDefaultAsync(entry => entry.UserId == userId, cancellationToken);

        if (preference is not null)
        {
            return preference;
        }

        var userExists = await _dbContext.Users.AnyAsync(u => u.Id == userId, cancellationToken);
        if (!userExists)
        {
            return null;
        }

        preference = new UserNotificationPreference
        {
            UserId = userId,
            LastStatsSentAtUtc = _timeProvider.GetUtcNow()
        };
        _dbContext.UserNotificationPreferences.Add(preference);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return preference;
    }

    private async Task WriteEventAsync(
        string eventName,
        object payload,
        SemaphoreSlim writeLock,
        CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(payload, StreamJsonOptions);
        await WriteEventAsync(eventName, json, writeLock, cancellationToken);
    }

    private async Task WriteEventAsync(
        string eventName,
        string payloadJson,
        SemaphoreSlim writeLock,
        CancellationToken cancellationToken)
    {
        var buffer = Encoding.UTF8.GetBytes($"event: {eventName}\ndata: {payloadJson}\n\n");

        await writeLock.WaitAsync(cancellationToken);
        try
        {
            await Response.Body.WriteAsync(buffer, cancellationToken);
            _logger.LogTrace(
                "SSE Response.Body.WriteAsync completed for event {EventName}. ByteCount={ByteCount}",
                eventName,
                buffer.Length);
            await Response.Body.FlushAsync(cancellationToken);
            _logger.LogTrace(
                "SSE Response.Body.FlushAsync completed for event {EventName}. ByteCount={ByteCount}",
                eventName,
                buffer.Length);
        }
        finally
        {
            writeLock.Release();
        }
    }

    private static bool TryParseEnvelope(RedisValue message, out string eventName, out string payloadJson)
    {
        eventName = string.Empty;
        payloadJson = string.Empty;

        if (message.IsNullOrEmpty)
        {
            return false;
        }

        using var document = JsonDocument.Parse(message.ToString());
        if (!document.RootElement.TryGetProperty("eventName", out var eventNameElement)
            || eventNameElement.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        if (!document.RootElement.TryGetProperty("payload", out var payloadElement))
        {
            return false;
        }

        eventName = eventNameElement.GetString() ?? string.Empty;
        payloadJson = payloadElement.GetRawText();
        return !string.IsNullOrWhiteSpace(eventName);
    }

    private static object CreateNotificationPayload(NotificationInboxMessage message)
    {
        return new
        {
            id = message.Id,
            jobId = message.JobId,
            type = message.Type.ToString(),
            subject = message.Subject,
            body = message.Body,
            payload = JsonSerializer.Deserialize<JsonElement>(message.PayloadJson),
            createdAtUtc = message.CreatedAtUtc,
            readAtUtc = message.ReadAtUtc
        };
    }

    private Guid GetAuthenticatedUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(userIdValue, out var userId))
        {
            throw new InvalidOperationException("Authenticated user identifier is missing.");
        }

        return userId;
    }
}
