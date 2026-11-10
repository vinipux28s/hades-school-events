using api.Data.Enums;

namespace api.Contracts.Registrations;

public sealed record MyRegistrationResponse(
    Guid Id,
    Guid EventId,
    string EventTitle,
    BookingStatus Status,
    DateTimeOffset RegisteredAtUtc,
    int? WaitlistPosition,
    DateTimeOffset StartsAtUtc,
    DateTimeOffset EndsAtUtc,
    string? Location);
