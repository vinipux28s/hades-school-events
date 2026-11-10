using api.Data.Enums;

namespace api.Contracts.Registrations;

public sealed record OrganizerRegistrationResponse(
    Guid Id,
    Guid UserId,
    string Name,
    string Email,
    DateTimeOffset RegisteredAtUtc,
    BookingStatus Status,
    int? Position);
