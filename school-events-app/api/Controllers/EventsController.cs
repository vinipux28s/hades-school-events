using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Data;
using api.Contracts.Events;
using api.Contracts.Registrations;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Security;
using api.Services.Attendance;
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
    IAttendanceTokenService attendanceTokenService,
    TimeProvider timeProvider,
    ILogger<EventsController> logger) : ControllerBase
{
    private const int MaxImagesPerEvent = 10;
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
    private readonly IAttendanceTokenService _attendanceTokenService = attendanceTokenService;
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

        var (callerRole, callerUserId) = await GetOptionalCallerContextAsync(cancellationToken);
        eventsQuery = ApplyEventVisibilityFilter(eventsQuery, callerRole, callerUserId);

        var events = await eventsQuery
            .OrderBy(schoolEvent => schoolEvent.StartsAtUtc)
            .ThenBy(schoolEvent => schoolEvent.Id)
            .Select(schoolEvent => new EventResponse(
                schoolEvent.Id,
                schoolEvent.OrganizerId,
                schoolEvent.Title,
                schoolEvent.Description,
                schoolEvent.Category,
                schoolEvent.StartsAtUtc,
                schoolEvent.EndsAtUtc,
                schoolEvent.Location,
                schoolEvent.Images
                    .OrderBy(eventImage => eventImage.SortOrder)
                    .Select(eventImage => new EventImageResponse(
                        eventImage.Id,
                        eventImage.Url,
                        eventImage.PublicId,
                        eventImage.SortOrder))
                    .ToList(),
                schoolEvent.Capacity,
                schoolEvent.Bookings.Count(booking => booking.Status == BookingStatus.Confirmed),
                schoolEvent.Bookings.Count(booking => booking.Status == BookingStatus.Attended),
                schoolEvent.Bookings.Count(booking => booking.Status == BookingStatus.Waitlisted),
                schoolEvent.Status,
                schoolEvent.IsCheckInOpen,
                schoolEvent.CreatedAtUtc,
                schoolEvent.UpdatedAtUtc))
            .ToListAsync(cancellationToken);

        return Ok(events);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> GetEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);

        if (schoolEvent is null)
        {
            return NotFound();
        }

        var (callerRole, callerUserId) = await GetOptionalCallerContextAsync(cancellationToken);
        if (!CanViewEvent(schoolEvent, callerRole, callerUserId))
        {
            if (callerRole == UserRole.Organizer
                && callerUserId.HasValue
                && schoolEvent.OrganizerId != callerUserId.Value)
            {
                return Forbid();
            }

            return NotFound();
        }

        var confirmedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var attendedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Attended,
            cancellationToken);
        var waitlistCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        return Ok(ToEventResponse(schoolEvent, confirmedCount, attendedCount, waitlistCount));
    }

    [Authorize]
    [HttpPost("images")]
    [RequestSizeLimit(MaxImagesPerEvent * MaxImageFileSizeBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxImagesPerEvent * MaxImageFileSizeBytes)]
    [ProducesResponseType<IReadOnlyCollection<UploadedEventImageResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyCollection<UploadedEventImageResponse>>> UploadEventImages(
        [FromForm] List<IFormFile> files,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(userId, cancellationToken);
        if (!CanManageEvents(currentRole))
        {
            return Forbid();
        }

        if (files.Count == 0)
        {
            return BadRequest(CreateValidationProblemDetails(nameof(files), "Select at least one image to upload."));
        }

        if (files.Count > MaxImagesPerEvent)
        {
            return BadRequest(CreateValidationProblemDetails(nameof(files), $"You can upload up to {MaxImagesPerEvent} images at once."));
        }

        var uploadedImages = new List<UploadedEventImageResponse>(files.Count);

        try
        {
            foreach (var file in files)
            {
                var validationProblem = ValidateImageFile(file);
                if (validationProblem is not null)
                {
                    return BadRequest(validationProblem);
                }
            }

            var uploadTasks = files.Select(async file =>
            {
                await using var stream = file.OpenReadStream();
                var uploadedImage = await _eventImageStorage.UploadAsync(stream, file.FileName, file.ContentType, cancellationToken);
                return new UploadedEventImageResponse(uploadedImage.PublicId, uploadedImage.Url);
            });

            uploadedImages.AddRange(await Task.WhenAll(uploadTasks));
        }
        catch (InvalidOperationException exception)
        {
            _logger.LogError(exception, "Event image storage is not configured.");
            return Problem(statusCode: StatusCodes.Status500InternalServerError, detail: exception.Message);
        }

        return StatusCode(StatusCodes.Status201Created, uploadedImages);
    }

    [Authorize]
    [HttpPost("images/release")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> ReleaseUploadedEventImages(
        [FromBody] ReleaseEventImagesRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(userId, cancellationToken);
        if (!CanManageEvents(currentRole))
        {
            return Forbid();
        }

        var publicIds = request.PublicIds
            .Where(publicId => !string.IsNullOrWhiteSpace(publicId))
            .Select(publicId => publicId.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (publicIds.Count == 0)
        {
            return NoContent();
        }

        if (publicIds.Count > MaxImagesPerEvent)
        {
            return BadRequest(CreateValidationProblemDetails(nameof(ReleaseEventImagesRequest.PublicIds), $"You can release up to {MaxImagesPerEvent} images at once."));
        }

        var attachedPublicIds = await _dbContext.EventImages
            .AsNoTracking()
            .Where(eventImage => publicIds.Contains(eventImage.PublicId))
            .Select(eventImage => eventImage.PublicId)
            .ToListAsync(cancellationToken);

        var attachedPublicIdSet = attachedPublicIds.ToHashSet(StringComparer.Ordinal);
        foreach (var publicId in publicIds.Where(publicId => !attachedPublicIdSet.Contains(publicId)))
        {
            try
            {
                await _eventImageStorage.DeleteAsync(publicId, cancellationToken);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "Failed to release uploaded event image {PublicId}.", publicId);
            }
        }

        return NoContent();
    }

    [Authorize]
    [HttpPost]
    [ProducesResponseType<EventResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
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

        var imageValidationProblem = await ValidateUploadedImagesAsync(request.Images, null, cancellationToken);
        if (imageValidationProblem is not null)
        {
            return BadRequest(imageValidationProblem);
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
            Capacity = request.Capacity,
            Status = request.Status,
            IsCheckInOpen = false,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Images = BuildNewEventImages(request.Images, now)
        };

        _dbContext.Events.Add(schoolEvent);

        NotificationJob? lifecycleJob = null;
        await using (var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            await _dbContext.SaveChangesAsync(cancellationToken);

            if (schoolEvent.Status == EventStatus.Published)
            {
                _logger.LogDebug(
                    "Event {EventId} is published at creation - enqueuing lifecycle notification",
                    schoolEvent.Id);
                lifecycleJob = await EnqueueEventLifecycleNotificationAsync(
                    schoolEvent,
                    NotificationJobType.EventPublished,
                    cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
        }

        if (lifecycleJob is not null)
        {
            await _notificationOutbox.SignalInsertedJobsAsync([lifecycleJob.Id], cancellationToken);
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
                && (booking.Status == BookingStatus.Confirmed
                    || booking.Status == BookingStatus.Waitlisted
                    || booking.Status == BookingStatus.Attended),
            cancellationToken);

        if (hasActiveBooking)
        {
            return Conflict(CreateProblemDetails("You already have an active booking for this event."));
        }

        var now = _timeProvider.GetUtcNow();
        var confirmedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var attendedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Attended,
            cancellationToken);
        var occupiedCount = confirmedCount + attendedCount;
        var waitlistCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == id && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        var booking = new Booking
        {
            Id = Guid.NewGuid(),
            EventId = schoolEvent.Id,
            UserId = userId,
            Status = occupiedCount < schoolEvent.Capacity ? BookingStatus.Confirmed : BookingStatus.Waitlisted,
            CreatedAtUtc = now,
            ConfirmedAtUtc = occupiedCount < schoolEvent.Capacity ? now : null
        };

        _logger.LogDebug("Attempting to add booking {BookingId} for user {UserId} status {Status}", booking.Id, userId, booking.Status);

        _dbContext.Bookings.Add(booking);
        NotificationJob? notificationJob = null;

        try
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            notificationJob = await EnqueueRegistrationNotificationAsync(
                booking,
                schoolEvent,
                booking.Status == BookingStatus.Waitlisted ? waitlistCount + 1 : null,
                cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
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
                await using var retryTransaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                notificationJob = await EnqueueRegistrationNotificationAsync(
                    waitlistedBooking,
                    schoolEvent,
                    waitlistCount + 1,
                    cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                await retryTransaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException retryException) when (TryMapBookingConflict(retryException, out var retryDetail))
            {
                _logger.LogError(retryException, "Retry booking save failed for waitlisted booking: {Detail}", retryDetail);
                return Conflict(CreateProblemDetails(retryDetail));
            }

            if (notificationJob is not null)
            {
                await _notificationOutbox.SignalInsertedJobsAsync([notificationJob.Id], cancellationToken);
            }

            return StatusCode(
                StatusCodes.Status201Created,
                RegistrationResponse.FromEntity(waitlistedBooking, waitlistCount + 1));
        }

        if (notificationJob is not null)
        {
            await _notificationOutbox.SignalInsertedJobsAsync([notificationJob.Id], cancellationToken);
        }

        _logger.LogInformation("Booking created {BookingId} for event {EventId} user {UserId} status {Status}", booking.Id, booking.EventId, booking.UserId, booking.Status);

        return StatusCode(
            StatusCodes.Status201Created,
            RegistrationResponse.FromEntity(
                booking,
                booking.Status == BookingStatus.Waitlisted ? waitlistCount + 1 : null));
    }

    [Authorize]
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
        var currentUserId = GetAuthenticatedUserId();
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        var registrations = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking =>
                booking.EventId == id
                && (booking.Status == BookingStatus.Confirmed || booking.Status == BookingStatus.Attended))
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

    [Authorize]
    [HttpPost("{id:guid}/start-checkin")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> StartCheckIn(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
        if (schoolEvent is null)
        {
            return NotFound();
        }

        var currentUserId = GetAuthenticatedUserId();
        var currentRole = await _userRoleCache.GetRoleAsync(currentUserId, cancellationToken);
        if (!CanStartCheckIn(schoolEvent, currentRole, currentUserId))
        {
            return Forbid();
        }

        if (schoolEvent.Status != EventStatus.Published)
        {
            return BadRequest(CreateBadRequestProblemDetails("Only published events can open check-in."));
        }

        if (!schoolEvent.IsCheckInOpen)
        {
            schoolEvent.IsCheckInOpen = true;
            schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();
            await _dbContext.SaveChangesAsync(cancellationToken);
            await EnqueueCheckInOpenedNotificationAsync(schoolEvent, cancellationToken);
        }

        var (confirmedCount, attendedCount, waitlistCount) = await GetEventAttendanceCountsAsync(id, cancellationToken);
        return Ok(ToEventResponse(schoolEvent, confirmedCount, attendedCount, waitlistCount));
    }

    [Authorize]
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
        var currentUserId = GetAuthenticatedUserId();
        if (!CanManageEvent(schoolEvent, currentRole, currentUserId))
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

    [Authorize]
    [HttpPost("{id:guid}/registrations/{registrationId:guid}/check-in")]
    [ProducesResponseType<CheckInResultResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CheckInResultResponse>> CheckInRegistration(
        Guid id,
        Guid registrationId,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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

        var booking = await _dbContext.Bookings
            .Include(currentBooking => currentBooking.User)
            .FirstOrDefaultAsync(
                currentBooking => currentBooking.EventId == id && currentBooking.Id == registrationId,
                cancellationToken);

        if (booking is null)
        {
            return NotFound();
        }

        return await MarkBookingAttendedAsync(schoolEvent, booking, cancellationToken);
    }

    [Authorize]
    [HttpPost("{id:guid}/verify-ticket")]
    [ProducesResponseType<CheckInResultResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CheckInResultResponse>> VerifyTicket(
        Guid id,
        [FromBody] VerifyTicketRequest request,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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

        var validation = _attendanceTokenService.ValidateToken(request.Payload);
        if (!validation.IsValid || validation.Claims is null)
        {
            return BadRequest(CreateBadRequestProblemDetails(validation.Error ?? "Ticket payload is invalid."));
        }

        if (validation.Claims.EventId != id)
        {
            return BadRequest(CreateBadRequestProblemDetails("This ticket does not belong to the selected event."));
        }

        var booking = await _dbContext.Bookings
            .Include(currentBooking => currentBooking.User)
            .FirstOrDefaultAsync(
                currentBooking => currentBooking.EventId == id && currentBooking.Id == validation.Claims.RegistrationId,
                cancellationToken);

        if (booking is null || booking.UserId != validation.Claims.UserId)
        {
            return BadRequest(CreateBadRequestProblemDetails("Ticket payload is invalid."));
        }

        return await MarkBookingAttendedAsync(schoolEvent, booking, cancellationToken);
    }

    [Authorize]
    [HttpPut("{id:guid}")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> UpdateEvent(
        Guid id,
        [FromBody] UpsertEventRequest request,
        CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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

        var imageValidationProblem = await ValidateUploadedImagesAsync(request.Images, schoolEvent, cancellationToken);
        if (imageValidationProblem is not null)
        {
            return BadRequest(imageValidationProblem);
        }

        var normalizedTitle = request.Title.Trim();
        var normalizedDescription = request.Description.Trim();
        var normalizedCategory = request.Category.Trim();
        var normalizedLocation = NormalizeOptionalValue(request.Location);
        var originalCapacity = schoolEvent.Capacity;
        var publishedEventLogisticsChanged =
            schoolEvent.Status == EventStatus.Published
            && request.Status == EventStatus.Published
            && HasPublishedEventLogisticsChanged(
                schoolEvent,
                normalizedTitle,
                normalizedDescription,
                normalizedCategory,
                request.StartsAtUtc,
                request.EndsAtUtc,
                normalizedLocation,
                request.Capacity);

        schoolEvent.Title = normalizedTitle;
        schoolEvent.Description = normalizedDescription;
        schoolEvent.Category = normalizedCategory;
        schoolEvent.StartsAtUtc = request.StartsAtUtc;
        schoolEvent.EndsAtUtc = request.EndsAtUtc;
        schoolEvent.Location = normalizedLocation;
        schoolEvent.Capacity = request.Capacity;
        schoolEvent.Status = request.Status;
        var now = _timeProvider.GetUtcNow();
        schoolEvent.UpdatedAtUtc = now;

        List<string> removedPublicIds;
        CapacityResizeOutcome resizeOutcome = CapacityResizeOutcome.None;
        removedPublicIds = ApplyEventImages(schoolEvent, request.Images, now);

        if (originalCapacity != request.Capacity)
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            await _dbContext.Database.ExecuteSqlRawAsync("LOCK TABLE bookings IN ACCESS EXCLUSIVE MODE", cancellationToken);

            await _dbContext.SaveChangesAsync(cancellationToken);
            resizeOutcome = await ApplyCapacityResizeAsync(schoolEvent, originalCapacity, now, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            IReadOnlyList<NotificationJob> stagedJobs = [];
            if (resizeOutcome.NotificationRequests.Count > 0)
            {
                stagedJobs = await _notificationOutbox.EnqueueManyAsync(resizeOutcome.NotificationRequests, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);

            if (stagedJobs.Count > 0)
            {
                await _notificationOutbox.SignalInsertedJobsAsync(stagedJobs.Select(job => job.Id), cancellationToken);
            }

            if (resizeOutcome.WaitlistChanged)
            {
                await EnqueueWaitlistPositionUpdatesAsync(schoolEvent, cancellationToken);
            }
        }
        else
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        await DeleteImagesAsync(removedPublicIds, cancellationToken);

        if (publishedEventLogisticsChanged)
        {
            await EnqueueEventUpdatedNotificationAsync(schoolEvent, cancellationToken);
        }

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize]
    [HttpPost("{id:guid}/publish")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> PublishEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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
            NotificationJob lifecycleJob;
            await using (var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken))
            {
                schoolEvent.Status = EventStatus.Published;
                schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();
                await _dbContext.SaveChangesAsync(cancellationToken);
                lifecycleJob = await EnqueueEventLifecycleNotificationAsync(
                    schoolEvent,
                    NotificationJobType.EventPublished,
                    cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }

            await _notificationOutbox.SignalInsertedJobsAsync([lifecycleJob.Id], cancellationToken);
        }

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize]
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType<EventResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<EventResponse>> CancelEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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
            NotificationJob lifecycleJob;
            await using (var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken))
            {
                schoolEvent.Status = EventStatus.Cancelled;
                schoolEvent.IsCheckInOpen = false;
                schoolEvent.UpdatedAtUtc = _timeProvider.GetUtcNow();
                await _dbContext.SaveChangesAsync(cancellationToken);
                lifecycleJob = await EnqueueEventLifecycleNotificationAsync(
                    schoolEvent,
                    NotificationJobType.EventCancelled,
                    cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }

            await _notificationOutbox.SignalInsertedJobsAsync([lifecycleJob.Id], cancellationToken);
        }

        return Ok(ToEventResponse(schoolEvent));
    }

    [Authorize]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteEvent(Guid id, CancellationToken cancellationToken)
    {
        var schoolEvent = await _dbContext.Events
            .Include(currentEvent => currentEvent.Images)
            .FirstOrDefaultAsync(currentEvent => currentEvent.Id == id, cancellationToken);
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

        var deletedPublicIds = schoolEvent.Images.Select(image => image.PublicId).ToList();
        _dbContext.Events.Remove(schoolEvent);
        await _dbContext.SaveChangesAsync(cancellationToken);
        await DeleteImagesAsync(deletedPublicIds, cancellationToken);

        return NoContent();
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

    private static string? NormalizeOptionalValue(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static bool CanManageEvents(UserRole? currentRole)
    {
        return currentRole is UserRole.Organizer or UserRole.SuperAdmin;
    }

    private static bool CanStartCheckIn(SchoolEvent schoolEvent, UserRole? currentRole, Guid currentUserId)
    {
        return currentRole == UserRole.SuperAdmin
            || (currentRole == UserRole.Organizer && schoolEvent.OrganizerId == currentUserId);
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

    private static ValidationProblemDetails? ValidateImageFile(IFormFile? file)
    {
        if (file is null || file.Length <= 0)
        {
            return CreateValidationProblemDetails(nameof(file), "Select an image to upload.");
        }

        if (file.Length > MaxImageFileSizeBytes)
        {
            return CreateValidationProblemDetails(nameof(file), $"Image uploads are limited to {MaxImageFileSizeBytes / (1024 * 1024)} MB.");
        }

        if (!AllowedImageContentTypes.Contains(file.ContentType))
        {
            return CreateValidationProblemDetails(nameof(file), "Only JPEG, PNG, and WebP images are supported.");
        }

        return null;
    }

    private async Task<ValidationProblemDetails?> ValidateUploadedImagesAsync(
        IReadOnlyCollection<UpsertEventImageRequest> images,
        SchoolEvent? schoolEvent,
        CancellationToken cancellationToken)
    {
        if (images.Count > MaxImagesPerEvent)
        {
            return CreateValidationProblemDetails(nameof(UpsertEventRequest.Images), $"You can attach up to {MaxImagesPerEvent} images per event.");
        }

        if (schoolEvent is null && images.Any(image => image.Id.HasValue))
        {
            return CreateValidationProblemDetails(nameof(UpsertEventRequest.Images), "New events cannot reference existing event image IDs.");
        }

        if (schoolEvent is not null)
        {
            var existingImageIds = schoolEvent.Images.Select(image => image.Id).ToHashSet();
            var unknownIds = images
                .Where(image => image.Id.HasValue && !existingImageIds.Contains(image.Id.Value))
                .Select(image => image.Id!.Value)
                .ToList();

            if (unknownIds.Count > 0)
            {
                return CreateValidationProblemDetails(nameof(UpsertEventRequest.Images), "One or more image references do not belong to this event.");
            }
        }

        var publicIds = images
            .Select(image => image.PublicId.Trim())
            .Where(publicId => !string.IsNullOrWhiteSpace(publicId))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (publicIds.Count == 0)
        {
            return null;
        }

        var conflictingPublicIdsQuery = _dbContext.EventImages
            .AsNoTracking()
            .Where(eventImage => publicIds.Contains(eventImage.PublicId));

        if (schoolEvent is not null)
        {
            conflictingPublicIdsQuery = conflictingPublicIdsQuery
                .Where(eventImage => eventImage.EventId != schoolEvent.Id);
        }

        var conflictingPublicIds = await conflictingPublicIdsQuery
            .Select(eventImage => eventImage.PublicId)
            .ToListAsync(cancellationToken);

        if (conflictingPublicIds.Count > 0)
        {
            return CreateValidationProblemDetails(nameof(UpsertEventRequest.Images), "One or more uploaded images are already attached to a different event.");
        }

        return null;
    }

    private static List<EventImage> BuildNewEventImages(
        IReadOnlyList<UpsertEventImageRequest> requestImages,
        DateTimeOffset createdAtUtc)
    {
        return requestImages
            .Select((requestImage, index) => new EventImage
            {
                Id = Guid.NewGuid(),
                PublicId = requestImage.PublicId.Trim(),
                Url = requestImage.Url.Trim(),
                SortOrder = index,
                CreatedAtUtc = createdAtUtc
            })
            .ToList();
    }

    private List<string> ApplyEventImages(
        SchoolEvent schoolEvent,
        IReadOnlyList<UpsertEventImageRequest> requestImages,
        DateTimeOffset createdAtUtc)
    {
        var existingImagesById = schoolEvent.Images.ToDictionary(image => image.Id);
        var requestedExistingIds = requestImages
            .Where(image => image.Id.HasValue)
            .Select(image => image.Id!.Value)
            .ToHashSet();

        var removedImages = schoolEvent.Images
            .Where(image => !requestedExistingIds.Contains(image.Id))
            .ToList();

        foreach (var removedImage in removedImages)
        {
            schoolEvent.Images.Remove(removedImage);
            _dbContext.EventImages.Remove(removedImage);
        }

        for (var index = 0; index < requestImages.Count; index++)
        {
            var requestImage = requestImages[index];
            if (requestImage.Id is Guid imageId)
            {
                var existingImage = existingImagesById[imageId];
                existingImage.SortOrder = index;
                continue;
            }

            var newImage = new EventImage
            {
                Id = Guid.NewGuid(),
                EventId = schoolEvent.Id,
                PublicId = requestImage.PublicId.Trim(),
                Url = requestImage.Url.Trim(),
                SortOrder = index,
                CreatedAtUtc = createdAtUtc
            };

            schoolEvent.Images.Add(newImage);
        }

        return removedImages.Select(image => image.PublicId).ToList();
    }

    private bool CanManageEvent(SchoolEvent schoolEvent, UserRole? currentRole, Guid currentUserId)
    {
        return currentRole == UserRole.SuperAdmin ||
               (currentRole == UserRole.Organizer && schoolEvent.OrganizerId == currentUserId);
    }

    private static ValidationProblemDetails CreateValidationProblemDetails(string key, string detail)
    {
        return new ValidationProblemDetails(new Dictionary<string, string[]>
        {
            [key] = [detail]
        });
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

    private static ProblemDetails CreateBadRequestProblemDetails(string detail)
    {
        return new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Attendance validation failed",
            Detail = detail
        };
    }

    private EventResponse ToEventResponse(
        SchoolEvent schoolEvent,
        int confirmedCount = 0,
        int attendedCount = 0,
        int waitlistCount = 0)
    {
        return EventResponse.FromEntity(
            schoolEvent,
            schoolEvent.Images
                .OrderBy(image => image.SortOrder)
                .Select(image => new EventImageResponse(
                    image.Id,
                    image.Url,
                    image.PublicId,
                    image.SortOrder))
                .ToList(),
            confirmedCount,
            attendedCount,
            waitlistCount);
    }

    private async Task<ActionResult<CheckInResultResponse>> MarkBookingAttendedAsync(
        SchoolEvent schoolEvent,
        Booking booking,
        CancellationToken cancellationToken)
    {
        if (schoolEvent.Status != EventStatus.Published)
        {
            return BadRequest(CreateBadRequestProblemDetails("Only published events can process check-in."));
        }

        if (!schoolEvent.IsCheckInOpen)
        {
            return BadRequest(CreateBadRequestProblemDetails("Check-in is not open for this event."));
        }

        if (booking.Status == BookingStatus.Waitlisted || booking.Status == BookingStatus.Cancelled)
        {
            return BadRequest(CreateBadRequestProblemDetails("Waitlisted/cancelled accounts cannot attend."));
        }

        if (booking.Status == BookingStatus.Attended)
        {
            return BadRequest(CreateBadRequestProblemDetails("This registration has already been checked in."));
        }

        if (booking.Status != BookingStatus.Confirmed)
        {
            return BadRequest(CreateBadRequestProblemDetails("Only confirmed registrations can be checked in."));
        }

        booking.Status = BookingStatus.Attended;
        await _dbContext.SaveChangesAsync(cancellationToken);
        await EnqueueRegistrationAttendedNotificationAsync(booking, schoolEvent, cancellationToken);

        var (confirmedCount, attendedCount, waitlistCount) = await GetEventAttendanceCountsAsync(schoolEvent.Id, cancellationToken);
        return Ok(
            new CheckInResultResponse(
                schoolEvent.Id,
                new OrganizerRegistrationResponse(
                    booking.Id,
                    booking.UserId,
                    booking.User.DisplayName,
                    booking.User.Email,
                    booking.CreatedAtUtc,
                    booking.Status,
                    null),
                confirmedCount,
                attendedCount,
                waitlistCount));
    }

    private async Task<(int ConfirmedCount, int AttendedCount, int WaitlistCount)> GetEventAttendanceCountsAsync(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var confirmedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Confirmed,
            cancellationToken);
        var attendedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Attended,
            cancellationToken);
        var waitlistCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == eventId && booking.Status == BookingStatus.Waitlisted,
            cancellationToken);

        return (confirmedCount, attendedCount, waitlistCount);
    }

    private async Task DeleteImagesAsync(IEnumerable<string> publicIds, CancellationToken cancellationToken)
    {
        foreach (var publicId in publicIds.Where(publicId => !string.IsNullOrWhiteSpace(publicId)).Distinct(StringComparer.Ordinal))
        {
            try
            {
                await _eventImageStorage.DeleteAsync(publicId, cancellationToken);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "Failed to delete stale event image {PublicId}.", publicId);
            }
        }
    }

    private async Task<(UserRole? Role, Guid? UserId)> GetOptionalCallerContextAsync(CancellationToken cancellationToken)
    {
        if (User.Identity?.IsAuthenticated != true)
        {
            return (null, null);
        }

        var userId = GetAuthenticatedUserId();
        var role = await _userRoleCache.GetRoleAsync(userId, cancellationToken);
        return (role, userId);
    }

    private static IQueryable<SchoolEvent> ApplyEventVisibilityFilter(
        IQueryable<SchoolEvent> query,
        UserRole? role,
        Guid? userId)
    {
        if (role == UserRole.SuperAdmin)
        {
            return query;
        }

        if (role == UserRole.Organizer && userId.HasValue)
        {
            return query.Where(schoolEvent =>
                schoolEvent.Status == EventStatus.Published
                || schoolEvent.OrganizerId == userId.Value);
        }

        return query.Where(schoolEvent => schoolEvent.Status == EventStatus.Published);
    }

    private static bool CanViewEvent(SchoolEvent schoolEvent, UserRole? role, Guid? userId)
    {
        if (role == UserRole.SuperAdmin)
        {
            return true;
        }

        if (role == UserRole.Organizer && userId.HasValue && schoolEvent.OrganizerId == userId.Value)
        {
            return true;
        }

        return schoolEvent.Status == EventStatus.Published;
    }

    private async Task<NotificationJob> EnqueueRegistrationNotificationAsync(
        Booking booking,
        SchoolEvent schoolEvent,
        int? waitlistPosition,
        CancellationToken cancellationToken)
    {
        var isWaitlisted = booking.Status == BookingStatus.Waitlisted;
        return await _notificationOutbox.EnqueueAsync(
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

    private async Task<NotificationJob> EnqueueEventLifecycleNotificationAsync(
        SchoolEvent schoolEvent,
        NotificationJobType type,
        CancellationToken cancellationToken)
    {
        var isCancelled = type == NotificationJobType.EventCancelled;
        return await _notificationOutbox.EnqueueAsync(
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

    private async Task EnqueueEventUpdatedNotificationAsync(
        SchoolEvent schoolEvent,
        CancellationToken cancellationToken)
    {
        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                NotificationJobType.EventUpdated,
                $"Event details updated for {schoolEvent.Title}",
                $"The organizer updated the schedule or location for {schoolEvent.Title}. Review the latest event details.",
                $"event:{schoolEvent.Id}:updated:{schoolEvent.UpdatedAtUtc.ToUnixTimeMilliseconds()}",
                EventId: schoolEvent.Id,
                Payload: new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    endsAtUtc = schoolEvent.EndsAtUtc,
                    location = schoolEvent.Location,
                    category = schoolEvent.Category,
                    capacity = schoolEvent.Capacity,
                    updatedAtUtc = schoolEvent.UpdatedAtUtc
                }),
            cancellationToken);
    }

    private async Task<CapacityResizeOutcome> ApplyCapacityResizeAsync(
        SchoolEvent schoolEvent,
        int originalCapacity,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (schoolEvent.Capacity == originalCapacity)
        {
            return CapacityResizeOutcome.None;
        }

        var notificationRequests = new List<OutboxNotificationRequest>();
        var attendedCount = await _dbContext.Bookings.CountAsync(
            booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Attended,
            cancellationToken);

        var confirmedBookings = await _dbContext.Bookings
            .Where(booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Confirmed)
            .OrderBy(booking => booking.CreatedAtUtc)
            .ThenBy(booking => booking.Id)
            .ToListAsync(cancellationToken);

        var availableConfirmedSlots = Math.Max(schoolEvent.Capacity - attendedCount, 0);

        if (availableConfirmedSlots > confirmedBookings.Count)
        {
            var bookingsToPromote = await _dbContext.Bookings
                .Where(booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Waitlisted)
                .OrderBy(booking => booking.CreatedAtUtc)
                .ThenBy(booking => booking.Id)
                .Take(availableConfirmedSlots - confirmedBookings.Count)
                .ToListAsync(cancellationToken);

            foreach (var booking in bookingsToPromote)
            {
                booking.Status = BookingStatus.Confirmed;
                booking.ConfirmedAtUtc = now;
                booking.CancelledAtUtc = null;

                notificationRequests.Add(
                    new OutboxNotificationRequest(
                        NotificationJobType.WaitlistPromoted,
                        $"You have a spot for {schoolEvent.Title}",
                        $"You were promoted from the waitlist and now have a confirmed spot for {schoolEvent.Title}.",
                        $"booking:{booking.Id}:WaitlistPromoted:{schoolEvent.Capacity}",
                        booking.UserId,
                        booking.EventId,
                        booking.Id,
                        new
                        {
                            eventTitle = schoolEvent.Title,
                            startsAtUtc = schoolEvent.StartsAtUtc,
                            location = schoolEvent.Location,
                            status = booking.Status.ToString()
                        }));
            }

            return new CapacityResizeOutcome(notificationRequests, bookingsToPromote.Count > 0);
        }

        if (availableConfirmedSlots < confirmedBookings.Count)
        {
            var bookingsToDemote = confirmedBookings
                .OrderByDescending(booking => booking.CreatedAtUtc)
                .ThenByDescending(booking => booking.Id)
                .Take(confirmedBookings.Count - availableConfirmedSlots)
                .ToList();

            foreach (var booking in bookingsToDemote)
            {
                booking.Status = BookingStatus.Waitlisted;
                booking.ConfirmedAtUtc = null;
                booking.CancelledAtUtc = null;

                notificationRequests.Add(
                    new OutboxNotificationRequest(
                        NotificationJobType.RegistrationDemotedToWaitlist,
                        $"Seat released for {schoolEvent.Title}",
                        $"Capacity changed for {schoolEvent.Title}, so your registration was moved back to the waitlist.",
                        $"booking:{booking.Id}:DemotedToWaitlist:{schoolEvent.Capacity}",
                        booking.UserId,
                        booking.EventId,
                        booking.Id,
                        new
                        {
                            eventTitle = schoolEvent.Title,
                            startsAtUtc = schoolEvent.StartsAtUtc,
                            location = schoolEvent.Location,
                            status = booking.Status.ToString()
                        }));
            }

            return new CapacityResizeOutcome(notificationRequests, bookingsToDemote.Count > 0);
        }

        return CapacityResizeOutcome.None;
    }

    private async Task EnqueueCheckInOpenedNotificationAsync(
        SchoolEvent schoolEvent,
        CancellationToken cancellationToken)
    {
        var confirmedBookings = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Confirmed)
            .OrderBy(booking => booking.CreatedAtUtc)
            .ThenBy(booking => booking.Id)
            .ToListAsync(cancellationToken);

        if (confirmedBookings.Count == 0)
        {
            _logger.LogInformation(
                "Check-in opened for event {EventId}, but no confirmed bookings were found for notification enqueue.",
                schoolEvent.Id);
            return;
        }

        var idempotencySuffix = schoolEvent.UpdatedAtUtc.ToUnixTimeMilliseconds();
        var requests = confirmedBookings.Select(booking =>
            new OutboxNotificationRequest(
                NotificationJobType.CheckInOpened,
                $"Check-in opened for {schoolEvent.Title}",
                $"The organizer has opened check-in for {schoolEvent.Title}.",
                $"event:{schoolEvent.Id}:checkin-opened:{booking.UserId}:{idempotencySuffix}",
                booking.UserId,
                schoolEvent.Id,
                booking.Id,
                new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location,
                    isCheckInOpen = schoolEvent.IsCheckInOpen
                }));

        await _notificationOutbox.EnqueueManyAsync(requests, cancellationToken);
        _logger.LogInformation(
            "Enqueued {Count} check-in opened notification jobs for event {EventId}.",
            confirmedBookings.Count,
            schoolEvent.Id);
    }

    private async Task EnqueueRegistrationAttendedNotificationAsync(
        Booking booking,
        SchoolEvent schoolEvent,
        CancellationToken cancellationToken)
    {
        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                NotificationJobType.RegistrationAttended,
                $"Checked in to {schoolEvent.Title}",
                $"Your ticket was verified successfully for {schoolEvent.Title}. Enjoy the event.",
                $"booking:{booking.Id}:attended",
                booking.UserId,
                schoolEvent.Id,
                booking.Id,
                new
                {
                    bookingId = booking.Id,
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    endsAtUtc = schoolEvent.EndsAtUtc,
                    location = schoolEvent.Location,
                    status = booking.Status.ToString(),
                    checkedInAtUtc = _timeProvider.GetUtcNow()
                }),
            cancellationToken);
    }

    private async Task EnqueueWaitlistPositionUpdatesAsync(
        SchoolEvent schoolEvent,
        CancellationToken cancellationToken)
    {
        var waitlistedBookings = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.EventId == schoolEvent.Id && booking.Status == BookingStatus.Waitlisted)
            .OrderBy(booking => booking.CreatedAtUtc)
            .ThenBy(booking => booking.Id)
            .ToListAsync(cancellationToken);

        var requests = waitlistedBookings.Select((booking, index) =>
            new OutboxNotificationRequest(
                NotificationJobType.WaitlistPositionChanged,
                $"Waitlist position updated for {schoolEvent.Title}",
                $"Your waitlist position for {schoolEvent.Title} is now #{index + 1}.",
                $"booking:{booking.Id}:WaitlistPosition:{index + 1}",
                booking.UserId,
                booking.EventId,
                booking.Id,
                new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location,
                    waitlistPosition = index + 1
                }));

        await _notificationOutbox.EnqueueManyAsync(requests, cancellationToken);
    }

    private static bool HasPublishedEventLogisticsChanged(
        SchoolEvent schoolEvent,
        string title,
        string description,
        string category,
        DateTimeOffset startsAtUtc,
        DateTimeOffset endsAtUtc,
        string? location,
        int capacity)
    {
        return schoolEvent.Title != title
            || schoolEvent.Description != description
            || schoolEvent.Category != category
            || schoolEvent.StartsAtUtc != startsAtUtc
            || schoolEvent.EndsAtUtc != endsAtUtc
            || schoolEvent.Location != location
            || schoolEvent.Capacity != capacity;
    }

    private sealed record CapacityResizeOutcome(
        IReadOnlyList<OutboxNotificationRequest> NotificationRequests,
        bool WaitlistChanged)
    {
        public static CapacityResizeOutcome None { get; } = new([], false);
    }
}
