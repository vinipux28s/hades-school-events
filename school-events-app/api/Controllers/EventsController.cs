using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using api.Contracts.Events;
using api.Contracts.Registrations;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Security;
using api.Services.Auth;
using api.Services.EventImages;
using api.Services.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace api.Controllers;

[ApiController]
[Route("api/events")]
public sealed class EventsController(
    SchoolEventsDbContext dbContext,
    IUserRoleCache userRoleCache,
    INotificationOutbox notificationOutbox,
    IEventImageStorage eventImageStorage,
    TimeProvider timeProvider,
    ILogger<EventsController> logger) : ControllerBase
{
    private const long MaxImageFileSizeBytes = 10 * 1024 * 1024;

    private static readonly HashSet<string> AllowedImageContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp"
    };

    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IUserRoleCache _userRoleCache = userRoleCache;
    private readonly INotificationOutbox _notificationOutbox = notificationOutbox;
    private readonly IEventImageStorage _eventImageStorage = eventImageStorage;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ILogger<EventsController> _logger = logger;

    [HttpGet]
    [ProducesResponseType<IReadOnlyCollection<EventResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyCollection<EventResponse>>> GetEvents(
        [FromQuery] GetEventsRequest request,
        CancellationToken cancellationToken)
    {
        IQueryable<SchoolEvent> eventsQuery = _dbContext.Events.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            var normalizedName = $"%{request.Name.Trim()}%";
            eventsQuery = eventsQuery.Where(schoolEvent => EF.Functions.ILike(schoolEvent.Title, normalizedName));
        }

        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var normalizedCategory = $"%{request.Category.Trim()}%";
            eventsQuery = eventsQuery.Where(schoolEvent => EF.Functions.ILike(schoolEvent.Category, normalizedCategory));
        }

        if (request.StartDate.HasValue)
        {
            eventsQuery = eventsQuery.Where(schoolEvent => schoolEvent.StartsAtUtc >= request.StartDate.Value);
        }

        if (request.EndDate.HasValue)
        {
            eventsQuery = eventsQuery.Where(schoolEvent => schoolEvent.StartsAtUtc <= request.EndDate.Value);
        }

        var events = await eventsQuery
            .OrderBy(schoolEvent => schoolEvent.StartsAtUtc)
            .ThenBy(schoolEvent => schoolEvent.Id)
            .Select(schoolEvent => new
            {
                Event = schoolEvent,
                ConfirmedCount = schoolEvent.Bookings.Count(booking => booking.Status == BookingStatus.Confirmed),
                WaitlistCount = schoolEvent.Bookings.Count(booking => booking.Status == BookingStatus.Waitlisted)
            })
            .ToListAsync(cancellationToken);

        return Ok(events.Select(entry => ToEventResponse(entry.Event, entry.ConfirmedCount, entry.WaitlistCount)).ToList());
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> GetEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null)
        {
            return NotFound();
        }

        var confirmedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var waitlistCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        return Ok(ToEventResponse(schoolEvent, confirmedCount, waitlistCount));
    }

    [HttpGet("{id:guid}/image")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetEventImage(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null || string.IsNullOrWhiteSpace(schoolEvent.ImageStorageKey))
        {
            return NotFound();
        }


        try
        {
            var image = await _eventImageStorage.DownloadAsync(schoolEvent.ImageStorageKey, cancellationToken);
            if (image is null)
            {
                return NotFound();
            }

            Response.Headers.CacheControl = "public,max-age=300";
            return File(image.Stream, image.ContentType);
        }
        catch (InvalidOperationException exception)
        {
            _logger.LogError(exception, "Event image storage is not configured.");
            return Problem(statusCode: StatusCodes.Status500InternalServerError, detail: exception.Message);
        }
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPost("images")]
    [RequestSizeLimit(MaxImageFileSizeBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxImageFileSizeBytes)]
    [ProducesResponseType<UploadEventImageResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UploadEventImageResponse>> UploadEventImage(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(userId, cancellationToken);
        if (!CanManageEvents(currentRole))
        {
            return Forbid();
        }

        if (file is null || file.Length <= 0)
        {
            return BadRequest(new ValidationProblemDetails(new Dictionary<string, string[]>
            {
                [nameof(file)] = ["Select an image to upload."]
            }));
        }

        if (file.Length > MaxImageFileSizeBytes)
        {
            return BadRequest(new ValidationProblemDetails(new Dictionary<string, string[]>
            {
                [nameof(file)] = [$"Image uploads are limited to {MaxImageFileSizeBytes / (1024 * 1024)} MB."]
            }));
        }

        if (!AllowedImageContentTypes.Contains(file.ContentType))
        {
            return BadRequest(new ValidationProblemDetails(new Dictionary<string, string[]>
            {
                [nameof(file)] = ["Only JPEG, PNG, and WebP images are supported."]
            }));
        }

        try
        {
            await using var stream = file.OpenReadStream();
            var uploadedImage = await _eventImageStorage.UploadAsync(stream, file.FileName, file.ContentType, cancellationToken);
            return StatusCode(StatusCodes.Status201Created, new UploadEventImageResponse(uploadedImage.ObjectKey));
        }
        catch (InvalidOperationException exception)
        {
            _logger.LogError(exception, "Event image storage is not configured.");
            return Problem(statusCode: StatusCodes.Status500InternalServerError, detail: exception.Message);
        }
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPost]
    [ProducesResponseType<EventResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<EventResponse>> CreateEvent(
        [FromBody] UpsertEventRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(userId, cancellationToken);
        if (!CanManageEvents(currentRole))
        {
            return Forbid();
        }

        var now = _timeProvider.GetUtcNow();
        _logger.LogDebug("CreateEvent requested by {UserId}: Title={Title} Status={Status}", userId, request.Title, request.Status);
        var schoolEvent = new SchoolEvent
        {
            Id = Guid.NewGuid(),
            OrganizerId = userId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            StartsAtUtc = request.StartsAtUtc,
            EndsAtUtc = request.EndsAtUtc,
            Location = NormalizeOptionalValue(request.Location),
            ImageStorageKey = ResolveImageStorageKey(request, null),
            Capacity = request.Capacity,
            Status = request.Status,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _dbContext.Events.Add(schoolEvent);
        await _dbContext.SaveChangesAsync(cancellationToken);

        if (schoolEvent.Status == EventStatus.Published)
        {
            _logger.LogDebug("Event {EventId} is published at creation - enqueuing lifecycle notification", schoolEvent.Id);
            await EnqueueEventLifecycleNotificationAsync(schoolEvent, NotificationJobType.EventPublished, cancellationToken);
        }

        return CreatedAtAction(nameof(GetEvent), new { id = schoolEvent.Id }, ToEventResponse(schoolEvent));
    }

    [Authorize]
    [HttpPost("{id:guid}/registrations")]
    [HttpPost("{id:guid}/bookings")]
    [ProducesResponseType<RegistrationResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RegistrationResponse>> BookSpot(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var userExists = await _dbContext.Users.AnyAsync(u => u.Id == userId, cancellationToken);
        if (!userExists)
        {
            return Unauthorized();
        }

        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        _logger.LogDebug("BookSpot requested by {UserId} for Event {EventId}", userId, id);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        if (schoolEvent.Status != EventStatus.Published)
        {
            return Conflict(CreateProblemDetails("Only published events can be booked."));
        }

        var hasActiveBooking = await _dbContext.Bookings.AnyAsync(
            booking => booking.EventId == id
                && booking.UserId == userId
                && (booking.Status == BookingStatus.Confirmed || booking.Status == BookingStatus.Waitlisted),
            cancellationToken);

        if (hasActiveBooking)
        {
            return Conflict(CreateProblemDetails("You already have an active booking for this event."));
        }

        var now = _timeProvider.GetUtcNow();
        var confirmedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var waitlistCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        var booking = new Booking
        {
            Id = Guid.NewGuid(),
            EventId = schoolEvent.Id,
            UserId = userId,
            Status = confirmedCount < schoolEvent.Capacity ? BookingStatus.Confirmed : BookingStatus.Waitlisted,
            CreatedAtUtc = now,
            ConfirmedAtUtc = confirmedCount < schoolEvent.Capacity ? now : null
        };

        _logger.LogDebug("Attempting to add booking {BookingId} for user {UserId} status {Status}", booking.Id, userId, booking.Status);

        _dbContext.Bookings.Add(booking);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (TryMapBookingConflict(exception, out var detail))
        {
            _logger.LogWarning(exception, "Booking save failed for {BookingId}: mapped detail={Detail}", booking.Id, detail);
            if (detail != "This event is already at full capacity.")
            {
                return Conflict(CreateProblemDetails(detail));
            }

            _dbContext.Entry(booking).State = EntityState.Detached;

            var waitlistedBooking = new Booking
            {
                Id = Guid.NewGuid(),
                EventId = schoolEvent.Id,
                UserId = userId,
                Status = BookingStatus.Waitlisted,
                CreatedAtUtc = now
            };

            _dbContext.Bookings.Add(waitlistedBooking);

            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException retryException) when (TryMapBookingConflict(retryException, out var retryDetail))
            {
                _logger.LogError(retryException, "Retry booking save failed for waitlisted booking: {Detail}", retryDetail);
                return Conflict(CreateProblemDetails(retryDetail));
            }

            await EnqueueRegistrationNotificationAsync(waitlistedBooking, schoolEvent, waitlistCount + 1, cancellationToken);

            return StatusCode(
                StatusCodes.Status201Created,
                RegistrationResponse.FromEntity(waitlistedBooking, waitlistCount + 1));
        }

        await EnqueueRegistrationNotificationAsync(
            booking,
            schoolEvent,
            booking.Status == BookingStatus.Waitlisted ? waitlistCount + 1 : null,
            cancellationToken);

        _logger.LogInformation("Booking created {BookingId} for event {EventId} user {UserId} status {Status}", booking.Id, booking.EventId, booking.UserId, booking.Status);

        return StatusCode(
            StatusCodes.Status201Created,
            RegistrationResponse.FromEntity(
                booking,
                booking.Status == BookingStatus.Waitlisted ? waitlistCount + 1 : null));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpGet("{id:guid}/registrations")]
    [ProducesResponseType<IReadOnlyCollection<OrganizerRegistrationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyCollection<OrganizerRegistrationResponse>>> GetConfirmedRegistrations(
        Guid id,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentRole = await _userRoleCache.GetRoleAsync(GetAuthenticatedUserId(), cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, GetAuthenticatedUserId()))
        {
            return Forbid();
        }

        var registrations = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == id && booking.Status == BookingStatus.Confirmed)
            .OrderBy(booking => booking.CreatedAtUtc)
            .ThenBy(booking => booking.Id)
            .Select(booking => new OrganizerRegistrationResponse(
                booking.Id,
                booking.UserId,
                booking.User.DisplayName,
                booking.User.Email,
                booking.CreatedAtUtc,
                booking.Status,
                null))
            .ToListAsync(cancellationToken);

        return Ok(registrations);
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpGet("{id:guid}/waitlist")]
    [ProducesResponseType<IReadOnlyCollection<OrganizerRegistrationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyCollection<OrganizerRegistrationResponse>>> GetWaitlist(
        Guid id,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentRole = await _userRoleCache.GetRoleAsync(GetAuthenticatedUserId(), cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, GetAuthenticatedUserId()))
        {
            return Forbid();
        }

        var waitlistEntries = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == id && booking.Status == BookingStatus.Waitlisted)
            .OrderBy(booking => booking.CreatedAtUtc)
            .ThenBy(booking => booking.Id)
            .Select(booking => new
            {
                booking.Id,
                booking.UserId,
                Name = booking.User.DisplayName,
                booking.User.Email,
                booking.CreatedAtUtc,
                booking.Status
            })
            .ToListAsync(cancellationToken);

        var waitlist = waitlistEntries
            .Select((booking, index) => new OrganizerRegistrationResponse(
                booking.Id,
                booking.UserId,
                booking.Name,
                booking.Email,
                booking.CreatedAtUtc,
                booking.Status,
                index + 1))
            .ToList();

        return Ok(waitlist);
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPut("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> UpdateEvent(
        Guid id,
        [FromBody] UpsertEventRequest request,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentUserId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(currentUserId, cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        var previousImageStorageKey = schoolEvent.ImageStorageKey;

        schoolEvent.Title = request.Title.Trim();
        schoolEvent.Description = request.Description.Trim();
        schoolEvent.Category = request.Category.Trim();
        schoolEvent.StartsAtUtc = request.StartsAtUtc;
        schoolEvent.EndsAtUtc = request.EndsAtUtc;
        schoolEvent.Location = NormalizeOptionalValue(request.Location);
        schoolEvent.ImageStorageKey = ResolveImageStorageKey(request, schoolEvent.ImageStorageKey);
        schoolEvent.Capacity = request.Capacity;
        schoolEvent.Status = request.Status;
        schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();

        await _dbContext.SaveChangesAsync(cancellationToken);
        await DeleteImageIfReplacedAsync(previousImageStorageKey, schoolEvent.ImageStorageKey, cancellationToken);

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPost("{id:guid}/publish")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> PublishEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentUserId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(currentUserId, cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        if (schoolEvent.Status != EventStatus.Published)
        {
            schoolEvent.Status = EventStatus.Published;
            schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();
            await _dbContext.SaveChangesAsync(cancellationToken);
            await EnqueueEventLifecycleNotificationAsync(schoolEvent, NotificationJobType.EventPublished, cancellationToken);
        }

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> CancelEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentUserId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(currentUserId, cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        if (schoolEvent.Status != EventStatus.Cancelled)
        {
            schoolEvent.Status = EventStatus.Cancelled;
            schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();
            await _dbContext.SaveChangesAsync(cancellationToken);
            await EnqueueEventLifecycleNotificationAsync(schoolEvent, NotificationJobType.EventCancelled, cancellationToken);
        }

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize(Roles = RoleNames.OrganizerOrSuperAdmin)]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events.FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentUserId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(currentUserId, cancellationToken);
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        var imageStorageKey = schoolEvent.ImageStorageKey;
        _dbContext.Events.Remove(schoolEvent);
        await _dbContext.SaveChangesAsync(cancellationToken);
        await DeleteImageIfReplacedAsync(imageStorageKey, null, cancellationToken);

        return NoContent();
    }

    private Guid GetAuthenticatedUserId()
    {
        var userId = TryGetAuthenticatedUserId();
        if (userId is null)
        {
            throw new InvalidOperationException("Authenticated user identifier is missing.");
        }

        return userId.Value;
    }

    private Guid? TryGetAuthenticatedUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        return Guid.TryParse(userIdValue, out var userId) ? userId : null;
    }

    private static string? NormalizeOptionalValue(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static string? ResolveImageStorageKey(UpsertEventRequest request, string? currentImageStorageKey)
    {
        return request.ImageAction switch
        {
            EventImageAction.Keep => currentImageStorageKey,
            EventImageAction.Remove => null,
            EventImageAction.Set => NormalizeOptionalValue(request.ImageUploadKey),
            _ => currentImageStorageKey
        };
    }

    private bool CanManageEvent(SchoolEvent schoolEvent, UserRole? currentRole, Guid? currentUserId)
    {
        return currentRole == UserRole.SuperAdmin ||
               (currentRole == UserRole.Organizer && currentUserId.HasValue && schoolEvent.OrganizerId == currentUserId.Value);
    }

    private static bool CanManageEvents(UserRole? currentRole)
    {
        return currentRole is UserRole.Organizer or UserRole.SuperAdmin;
    }

    private static bool TryMapBookingConflict(DbUpdateException exception, out string detail)
    {
        if (exception.InnerException is PostgresException postgresException)
        {
            if (postgresException.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                detail = "You already have an active booking for this event.";
                return true;
            }

            if (postgresException.SqlState == PostgresErrorCodes.RaiseException)
            {
                detail = "This event is already at full capacity.";
                return true;
            }
        }

        detail = string.Empty;
        return false;
    }

    private ProblemDetails CreateProblemDetails(string detail)
    {
        return new ProblemDetails
        {
            Status = StatusCodes.Status409Conflict,
            Title = "Booking conflict",
            Detail = detail
        };
    }

    private EventResponse ToEventResponse(
        SchoolEvent schoolEvent,
        int confirmedCount = 0,
        int waitlistCount = 0)
    {
        return EventResponse.FromEntity(schoolEvent, BuildEventImageUrl(schoolEvent), confirmedCount, waitlistCount);
    }

    private string? BuildEventImageUrl(SchoolEvent schoolEvent)
    {
        if (string.IsNullOrWhiteSpace(schoolEvent.ImageStorageKey))
        {
            return null;
        }

        return $"{Request.Scheme}://{Request.Host}/api/events/{schoolEvent.Id}/image";
    }

    private async Task DeleteImageIfReplacedAsync(
        string? previousImageStorageKey,
        string? currentImageStorageKey,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(previousImageStorageKey) ||
            string.Equals(previousImageStorageKey, currentImageStorageKey, StringComparison.Ordinal))
        {
            return;
        }

        try
        {
            await _eventImageStorage.DeleteAsync(previousImageStorageKey, cancellationToken);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Failed to delete stale event image {ImageStorageKey}.", previousImageStorageKey);
        }
    }

    private async Task EnqueueRegistrationNotificationAsync(
        Booking booking,
        SchoolEvent schoolEvent,
        int? waitlistPosition,
        CancellationToken cancellationToken)
    {
        var isWaitlisted = booking.Status == BookingStatus.Waitlisted;
        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                isWaitlisted ? NotificationJobType.RegistrationWaitlisted : NotificationJobType.RegistrationConfirmed,
                isWaitlisted ? $"Waitlisted for {schoolEvent.Title}" : $"Registration confirmed for {schoolEvent.Title}",
                isWaitlisted
                    ? $"You are #{waitlistPosition} on the waitlist for {schoolEvent.Title}."
                    : $"You have a confirmed spot for {schoolEvent.Title}.",
                $"booking:{booking.Id}:{booking.Status}",
                booking.UserId,
                schoolEvent.Id,
                booking.Id,
                new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location,
                    waitlistPosition
                }),
            cancellationToken);
    }

    private async Task EnqueueEventLifecycleNotificationAsync(
        SchoolEvent schoolEvent,
        NotificationJobType type,
        CancellationToken cancellationToken)
    {
        var isCancelled = type == NotificationJobType.EventCancelled;
        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                type,
                isCancelled ? $"{schoolEvent.Title} was cancelled" : $"{schoolEvent.Title} was published",
                isCancelled
                    ? $"{schoolEvent.Title} has been cancelled by the organizer."
                    : $"{schoolEvent.Title} is now open for registration.",
                $"event:{schoolEvent.Id}:{type}",
                schoolEvent.OrganizerId,
                schoolEvent.Id,
                Payload: new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location
                }),
            cancellationToken);
    }
}