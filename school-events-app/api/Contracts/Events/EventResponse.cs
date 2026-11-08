using api.Data.Entities;
using api.Data.Enums;

namespace api.Contracts.Events;

public sealed record EventResponse(
    Guid Id,
    Guid OrganizerId,
    string Title,
    string Description,
    string Category,
    DateTimeOffset StartsAtUtc,
    DateTimeOffset EndsAtUtc,
    string? Location,
    IReadOnlyCollection<EventImageResponse> Images,
    int Capacity,
    int ConfirmedCount,
    int AttendedCount,
    int WaitlistCount,
    EventStatus Status,
    bool IsCheckInOpen,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc)
{
    public static EventResponse FromEntity(
        SchoolEvent schoolEvent,
        IReadOnlyCollection<EventImageResponse> images,
        int confirmedCount = 0,
        int attendedCount = 0,
        int waitlistCount = 0)
    {
        return new EventResponse(
            schoolEvent.Id,
            schoolEvent.OrganizerId,
            schoolEvent.Title,
            schoolEvent.Description,
            schoolEvent.Category,
            schoolEvent.StartsAtUtc,
            schoolEvent.EndsAtUtc,
            schoolEvent.Location,
            images,
            schoolEvent.Capacity,
            confirmedCount,
            attendedCount,
            waitlistCount,
            schoolEvent.Status,
            schoolEvent.IsCheckInOpen,
            schoolEvent.CreatedAtUtc,
            schoolEvent.UpdatedAtUtc);
    }
}
