using api.Data.Enums;

namespace api.Contracts.Registrations;

public sealed record RegistrationTicketResponse(
    Guid RegistrationId,
    Guid EventId,
    BookingStatus Status,
    bool IsCheckInOpen,
    string? Payload,
    DateTimeOffset GeneratedAtUtc,
    DateTimeOffset ExpiresAtUtc,
    int RefreshIntervalSeconds,
    int ConfirmedCount,
    int AttendedCount,
    int WaitlistCount);
