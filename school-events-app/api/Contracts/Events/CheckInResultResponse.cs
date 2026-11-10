using api.Contracts.Registrations;

namespace api.Contracts.Events;

public sealed record CheckInResultResponse(
    Guid EventId,
    OrganizerRegistrationResponse Registration,
    int ConfirmedCount,
    int AttendedCount,
    int WaitlistCount);
