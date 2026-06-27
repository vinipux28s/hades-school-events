using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Channels;
using api.Contracts.Notifications;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace api.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(
    SchoolEventsDbContext dbContext,
    IConfiguration configuration,
    TimeProvider timeProvider,
    IHostApplicationLifetime applicationLifetime,
    ILogger<NotificationsController> logger) : ControllerBase
{
    private static readonly JsonSerializerOptions StreamJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(180);

    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly string? _connectionString = configuration.GetConnectionString("DefaultConnection");
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly IHostApplicationLifetime _applicationLifetime = applicationLifetime;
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
        _logger.LogInformation("SSE stream opened for user {UserId}", userId);
        if (string.IsNullOrWhiteSpace(_connectionString))
        {
            Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            return;
        }

        Response.Headers.CacheControl = "no-cache";
        Response.Headers.Connection = "keep-alive";
        Response.Headers.Append("X-Accel-Buffering", "no");
        Response.ContentType = "text/event-stream";

        await WriteEventAsync("connected", new { connectedAtUtc = _timeProvider.GetUtcNow() }, streamCancellationToken);
        _logger.LogDebug("SSE: flushed unread messages for user {UserId}", userId);
        await FlushUnreadMessagesAsync(userId, streamCancellationToken);

        var pendingInboxSignals = Channel.CreateUnbounded<bool>();
        var pendingEventCounters = Channel.CreateUnbounded<string>();
        using var heartbeatTimer = new PeriodicTimer(HeartbeatInterval);

        await using var connection = new NpgsqlConnection(_connectionString);
        await connection.OpenAsync(streamCancellationToken);
        await using (var command = new NpgsqlCommand("LISTEN notification_inbox_inserted; LISTEN event_counters_updated;", connection))
        {
            await command.ExecuteNonQueryAsync(streamCancellationToken);
        }

        connection.Notification += (_, args) =>
        {
            if (args.Channel == "notification_inbox_inserted" && args.Payload == userId.ToString())
            {
                pendingInboxSignals.Writer.TryWrite(true);
            }
            else if (args.Channel == "event_counters_updated")
            {
                pendingEventCounters.Writer.TryWrite(args.Payload ?? string.Empty);
            }
        };

        var waitForDatabaseSignalsTask = PumpNotificationConnectionAsync(connection, pendingInboxSignals.Writer, streamCancellationToken);

        try
        {
            while (!streamCancellationToken.IsCancellationRequested)
            {
                var heartbeatTask = heartbeatTimer.WaitForNextTickAsync(streamCancellationToken).AsTask();
                var inboxSignalTask = pendingInboxSignals.Reader.ReadAsync(streamCancellationToken).AsTask();
                var eventCountersTask = pendingEventCounters.Reader.ReadAsync(streamCancellationToken).AsTask();
                var completedTask = await Task.WhenAny(heartbeatTask, inboxSignalTask, eventCountersTask);

                if (completedTask == inboxSignalTask)
                {
                    await inboxSignalTask;
                    _logger.LogDebug("SSE: database signalled new inbox messages for user {UserId}", userId);
                    await FlushUnreadMessagesAsync(userId, streamCancellationToken);
                    continue;
                }

                if (completedTask == eventCountersTask)
                {
                    var payload = await eventCountersTask;
                    try
                    {
                        var doc = JsonSerializer.Deserialize<JsonElement>(payload);
                        _logger.LogDebug("SSE: broadcasting event_counters_updated payload for user {UserId}", userId);
                        await WriteEventAsync("event_counters_updated", doc, streamCancellationToken);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Failed to parse event_counters_updated payload: {Payload}", payload);
                    }
                    continue;
                }

                if (!await heartbeatTask)
                {
                    break;
                }

                await WriteEventAsync("ping", new { sentAtUtc = _timeProvider.GetUtcNow() }, streamCancellationToken);
                _logger.LogDebug("SSE: ping sent to user {UserId}", userId);
            }
        }
        catch (OperationCanceledException) when (streamCancellationToken.IsCancellationRequested)
        {
        }
        finally
        {
            pendingInboxSignals.Writer.TryComplete();
            pendingEventCounters.Writer.TryComplete();
            await waitForDatabaseSignalsTask;
            _logger.LogInformation("SSE stream closed for user {UserId}", userId);
        }
    }

    private static async Task PumpNotificationConnectionAsync(
        NpgsqlConnection connection,
        ChannelWriter<bool> writer,
        CancellationToken cancellationToken)
    {
        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                await connection.WaitAsync(cancellationToken);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
        }
        finally
        {
            writer.TryComplete();
        }
    }

    private async Task FlushUnreadMessagesAsync(Guid userId, CancellationToken cancellationToken)
    {
        // Send unread messages to the connected client but do NOT mark them as read here.
        // The client will mark messages as read when they are actually viewed in the UI.
        var messages = await _dbContext.NotificationInboxMessages
            .Where(message => message.UserId == userId && message.ReadAtUtc == null)
            .OrderBy(message => message.CreatedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        _logger.LogDebug("FlushUnreadMessagesAsync: found {Count} unread messages for user {UserId}", messages.Count, userId);

        foreach (var message in messages)
        {
            await WriteEventAsync("notification", NotificationMessageResponse.FromEntity(message), cancellationToken);
        }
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

        // Ensure the user exists before creating a preference row to avoid FK violations.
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

    private async Task WriteEventAsync(string eventName, object payload, CancellationToken cancellationToken)
    {
        try
        {
            _logger.LogDebug("SSE WriteEvent: {Event} payload keys: {Keys}", eventName, string.Join(',', payload.GetType().GetProperties().Select(p => p.Name)));
        }
        catch
        {
            // ignore logging errors
        }
        var json = JsonSerializer.Serialize(payload, StreamJsonOptions);
        await Response.WriteAsync($"event: {eventName}\n", cancellationToken);
        await Response.WriteAsync($"data: {json}\n\n", cancellationToken);
        await Response.Body.FlushAsync(cancellationToken);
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
