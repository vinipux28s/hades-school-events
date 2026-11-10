using api.Data.Enums;

namespace api.Data.Entities;

public sealed class Booking
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public Guid EventId { get; set; }

    public BookingStatus Status { get; set; } = BookingStatus.Confirmed;

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? ConfirmedAtUtc { get; set; }

    public DateTimeOffset? CancelledAtUtc { get; set; }

    public User User { get; set; } = null!;

    public SchoolEvent Event { get; set; } = null!;
}
