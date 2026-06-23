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
    TimeProvider timeProvider) : ControllerBase
{
    private static readonly JsonSerializerOptions StreamJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(180);

    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly string? _connectionString = configuration.GetConnectionString("DefaultConnection");
    private readonly TimeProvider _timeProvider = timeProvider;

    [HttpGet("preferences")]
    [ProducesResponseType<NotificationPreferenceResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferenceResponse>> GetPreferences(CancellationToken cancellationToken)
    {
        var preference = await GetOrCreatePreferenceAsync(GetAuthenticatedUserId(), cancellationToken);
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

        var preference = await GetOrCreatePreferenceAsync(GetAuthenticatedUserId(), cancellationToken);
        preference.EmailEnabled = request.EmailEnabled;
        preference.PushEnabled = request.PushEnabled;
        preference.RoleChangeNotifications = request.RoleChangeNotifications;
        preference.ReminderHoursBefore = normalizedReminderHours;
        preference.OrganizerStatsFrequency = request.OrganizerStatsFrequency;

        await _dbContext.SaveChangesAsync(cancellationToken);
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

    [HttpPost("inbox/{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var message = await _dbContext.NotificationInboxMessages
            .FirstOrDefaultAsync(entry => entry.Id == id && entry.UserId == userId, cancellationToken);

        if (message is null)
        {
            return NotFound();
        }

        message.ReadAtUtc ??= _timeProvider.GetUtcNow();
        await _dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpGet("stream")]
    [Produces("text/event-stream")]
    public async Task Stream(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (string.IsNullOrWhiteSpace(_connectionString))
        {
            Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            return;
        }

        Response.Headers.CacheControl = "no-cache";
        Response.Headers.Connection = "keep-alive";
        Response.Headers.Append("X-Accel-Buffering", "no");
        Response.ContentType = "text/event-stream";

        await WriteEventAsync("connected", new { connectedAtUtc = _timeProvider.GetUtcNow() }, cancellationToken);
        await FlushUnreadMessagesAsync(userId, cancellationToken);

        var pendingInboxSignals = Channel.CreateUnbounded<bool>();
        using var heartbeatTimer = new PeriodicTimer(HeartbeatInterval);

        await using var connection = new NpgsqlConnection(_connectionString);
        await connection.OpenAsync(cancellationToken);
        await using (var command = new NpgsqlCommand("LISTEN notification_inbox_inserted;", connection))
        {
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        connection.Notification += (_, args) =>
        {
            if (args.Channel == "notification_inbox_inserted" && args.Payload == userId.ToString())
            {
                pendingInboxSignals.Writer.TryWrite(true);
            }
        };

        var waitForDatabaseSignalsTask = PumpNotificationConnectionAsync(connection, pendingInboxSignals.Writer, cancellationToken);

        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                var heartbeatTask = heartbeatTimer.WaitForNextTickAsync(cancellationToken).AsTask();
                var inboxSignalTask = pendingInboxSignals.Reader.ReadAsync(cancellationToken).AsTask();
                var completedTask = await Task.WhenAny(heartbeatTask, inboxSignalTask);

                if (completedTask == inboxSignalTask)
                {
                    await inboxSignalTask;
                    await FlushUnreadMessagesAsync(userId, cancellationToken);
                    continue;
                }

                if (!await heartbeatTask)
                {
                    break;
                }

                await WriteEventAsync("ping", new { sentAtUtc = _timeProvider.GetUtcNow() }, cancellationToken);
            }
        }
        finally
        {
            pendingInboxSignals.Writer.TryComplete();
            await waitForDatabaseSignalsTask;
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
        var now = _timeProvider.GetUtcNow();
        var messages = await _dbContext.NotificationInboxMessages
            .Where(message => message.UserId == userId && message.ReadAtUtc == null)
            .OrderBy(message => message.CreatedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        foreach (var message in messages)
        {
            await WriteEventAsync("notification", NotificationMessageResponse.FromEntity(message), cancellationToken);
            message.ReadAtUtc = now;
        }

        if (messages.Count > 0)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task<UserNotificationPreference> GetOrCreatePreferenceAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var preference = await _dbContext.UserNotificationPreferences
            .FirstOrDefaultAsync(entry => entry.UserId == userId, cancellationToken);

        if (preference is not null)
        {
            return preference;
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
