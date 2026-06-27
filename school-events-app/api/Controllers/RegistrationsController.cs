using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;
using api.Contracts.Registrations;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using api.Services.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace api.Controllers;

[ApiController]
[Route("api/registrations")]
public sealed class RegistrationsController(
    SchoolEventsDbContext dbContext,
    INotificationOutbox notificationOutbox,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly INotificationOutbox _notificationOutbox = notificationOutbox;
    private readonly TimeProvider _timeProvider = timeProvider;

    [Authorize]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CancelRegistration(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var booking = await _dbContext.Bookings
            .FirstOrDefaultAsync(currentBooking => currentBooking.Id == id && currentBooking.UserId == userId, cancellationToken);

        if (booking is null)
        {
            return NotFound();
        }

        if (booking.Status == BookingStatus.Cancelled)
        {
            return NoContent();
        }

        var now = _timeProvider.GetUtcNow();

        // Cancel and promotion happen in one transaction so a freed confirmed seat is
        // immediately reassigned to the oldest waitlisted registration.
        await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

        var freedConfirmedSeat = booking.Status == BookingStatus.Confirmed;
        Booking? promotedBooking = null;
        booking.Status = BookingStatus.Cancelled;
        booking.ConfirmedAtUtc = null;
        booking.CancelledAtUtc = now;

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (freedConfirmedSeat)
        {
            promotedBooking = await _dbContext.Bookings
                .Where(currentBooking => currentBooking.EventId == booking.EventId && currentBooking.Status == BookingStatus.Waitlisted)
                .OrderBy(currentBooking => currentBooking.CreatedAtUtc)
                .ThenBy(currentBooking => currentBooking.Id)
                .FirstOrDefaultAsync(cancellationToken);

            if (promotedBooking is not null)
            {
                promotedBooking.Status = BookingStatus.Confirmed;
                promotedBooking.ConfirmedAtUtc = now;
                promotedBooking.CancelledAtUtc = null;
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
        }
        await transaction.CommitAsync(cancellationToken);

        var schoolEvent = await _dbContext.Events
            .AsNoTracking()
            .FirstAsync(currentEvent => currentEvent.Id == booking.EventId, cancellationToken);

        await _notificationOutbox.EnqueueAsync(
            new OutboxNotificationRequest(
                NotificationJobType.RegistrationCancelled,
                $"Registration cancelled for {schoolEvent.Title}",
                $"Your registration for {schoolEvent.Title} has been cancelled.",
                $"booking:{booking.Id}:Cancelled",
                booking.UserId,
                booking.EventId,
                booking.Id,
                new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location
                }),
            cancellationToken);

        if (promotedBooking is not null)
        {
            await _notificationOutbox.EnqueueAsync(
                new OutboxNotificationRequest(
                    NotificationJobType.WaitlistPromoted,
                    $"You have a spot for {schoolEvent.Title}",
                    $"You were promoted from the waitlist and now have a confirmed spot for {schoolEvent.Title}.",
                    $"booking:{promotedBooking.Id}:WaitlistPromoted",
                    promotedBooking.UserId,
                    promotedBooking.EventId,
                    promotedBooking.Id,
                    new
                    {
                        eventTitle = schoolEvent.Title,
                        startsAtUtc = schoolEvent.StartsAtUtc,
                        location = schoolEvent.Location
                    }),
                cancellationToken);
        }

        if (freedConfirmedSeat)
        {
            await EnqueueWaitlistPositionUpdatesAsync(schoolEvent, cancellationToken);
        }

        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    [ProducesResponseType<IReadOnlyCollection<MyRegistrationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyCollection<MyRegistrationResponse>>> GetMyRegistrations(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        var registrations = await _dbContext.Bookings
            .AsNoTracking()
            .Where(booking => booking.UserId == userId)
            .OrderByDescending(booking => booking.CreatedAtUtc)
            .ThenByDescending(booking => booking.Id)
            .Select(booking => new MyRegistrationResponse(
                booking.Id,
                booking.EventId,
                booking.Event.Title,
                booking.Status,
                booking.CreatedAtUtc,
                booking.Status == BookingStatus.Waitlisted
                    ? _dbContext.Bookings.Count(waitlistedBooking =>
                        waitlistedBooking.EventId == booking.EventId
                        && waitlistedBooking.Status == BookingStatus.Waitlisted
                        && (waitlistedBooking.CreatedAtUtc < booking.CreatedAtUtc
                            || (waitlistedBooking.CreatedAtUtc == booking.CreatedAtUtc && waitlistedBooking.Id <= booking.Id)))
                    : null,
                booking.Event.StartsAtUtc,
                booking.Event.EndsAtUtc,
                booking.Event.Location))
            .ToListAsync(cancellationToken);

        return Ok(registrations);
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

    private async Task EnqueueWaitlistPositionUpdatesAsync(
        SchoolEvent schoolEvent,
        CancellationToken cancellationToken)
    {
        var waitlistedBookings = await _dbContext.Bookings
            .AsNoTracking()
            .Where(currentBooking => currentBooking.EventId == schoolEvent.Id && currentBooking.Status == BookingStatus.Waitlisted)
            .OrderBy(currentBooking => currentBooking.CreatedAtUtc)
            .ThenBy(currentBooking => currentBooking.Id)
            .ToListAsync(cancellationToken);

        var requests = waitlistedBookings.Select((waitlistedBooking, index) =>
            new OutboxNotificationRequest(
                NotificationJobType.WaitlistPositionChanged,
                $"Waitlist position updated for {schoolEvent.Title}",
                $"Your waitlist position for {schoolEvent.Title} is now #{index + 1}.",
                $"booking:{waitlistedBooking.Id}:WaitlistPosition:{index + 1}",
                waitlistedBooking.UserId,
                waitlistedBooking.EventId,
                waitlistedBooking.Id,
                new
                {
                    eventTitle = schoolEvent.Title,
                    startsAtUtc = schoolEvent.StartsAtUtc,
                    location = schoolEvent.Location,
                    waitlistPosition = index + 1
                }));

        await _notificationOutbox.EnqueueManyAsync(requests, cancellationToken);
    }
}
