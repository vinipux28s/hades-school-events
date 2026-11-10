using api.Data.Entities;
using api.Data.Enums;

namespace api.Contracts.Registrations;

public sealed record RegistrationResponse(
    Guid Id,
    Guid EventId,
    Guid UserId,
    BookingStatus Status,
    DateTimeOffset RegisteredAtUtc,
    int? WaitlistPosition)
{
    public static RegistrationResponse FromEntity(
        Booking booking,
        int? waitlistPosition = null)
    {
        return new RegistrationResponse(
            booking.Id,
            booking.EventId,
            booking.UserId,
            booking.Status,
            booking.CreatedAtUtc,
            waitlistPosition);
    }
}
