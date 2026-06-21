using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;
using api.Contracts.Registrations;
using api.Data;
using api.Data.Entities;
using api.Data.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace api.Controllers;

[ApiController]
[Route("api/registrations")]
public sealed class RegistrationsController(
    SchoolEventsDbContext dbContext,
    TimeProvider timeProvider) : ControllerBase
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly TimeProvider _timeProvider = timeProvider;

    [Authorize]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CancelRegistration(Guid id, CancellationToken cancellationToken)
    {
        if (!User.IsInRole(nameof(UserRole.Student)))
        {
            return Forbid();
        }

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
        booking.Status = BookingStatus.Cancelled;
        booking.ConfirmedAtUtc = null;
        booking.CancelledAtUtc = now;

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (freedConfirmedSeat)
        {
            var promotedBooking = await _dbContext.Bookings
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

        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    [ProducesResponseType<IReadOnlyCollection<MyRegistrationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyCollection<MyRegistrationResponse>>> GetMyRegistrations(CancellationToken cancellationToken)
    {
        if (!User.IsInRole(nameof(UserRole.Student)))
        {
            return Forbid();
        }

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
}
