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
    int Capacity,
    EventStatus Status,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc)
{
    public static EventResponse FromEntity(SchoolEvent schoolEvent)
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
            schoolEvent.Capacity,
            schoolEvent.Status,
            schoolEvent.CreatedAtUtc,
            schoolEvent.UpdatedAtUtc);
    }
}
