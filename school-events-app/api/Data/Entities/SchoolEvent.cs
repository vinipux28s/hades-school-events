using api.Data.Enums;

namespace api.Data.Entities;

public sealed class SchoolEvent
{
    public Guid Id { get; set; }

    public Guid OrganizerId { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public string Category { get; set; } = "General";

    public DateTimeOffset StartsAtUtc { get; set; }

    public DateTimeOffset EndsAtUtc { get; set; }

    public string? Location { get; set; }

    public int Capacity { get; set; }

    public EventStatus Status { get; set; } = EventStatus.Draft;

    public bool IsCheckInOpen { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset UpdatedAtUtc { get; set; }

    public User Organizer { get; set; } = null!;

    public ICollection<EventImage> Images { get; set; } = new List<EventImage>();

    public ICollection<Booking> Bookings { get; set; } = new List<Booking>();
}
