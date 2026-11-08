using api.Data.Enums;

namespace api.Data.Entities;

public sealed class User
{
    public Guid Id { get; set; }

    public string Email { get; set; } = string.Empty;

    public string DisplayName { get; set; } = string.Empty;

    public UserRole Role { get; set; } = UserRole.Student;

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset UpdatedAtUtc { get; set; }

    public ICollection<UserIdentity> Identities { get; set; } = new List<UserIdentity>();

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();

    public ICollection<Booking> Bookings { get; set; } = new List<Booking>();

    public ICollection<SchoolEvent> OrganizedEvents { get; set; } = new List<SchoolEvent>();
}
