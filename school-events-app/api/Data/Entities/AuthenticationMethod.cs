using api.Data.Enums;

namespace api.Data.Entities;

public sealed class AuthenticationMethod
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public AuthenticationProvider Provider { get; set; }

    public string? ProviderSubject { get; set; }

    public string? PasswordHash { get; set; }

    public DateTimeOffset LinkedAtUtc { get; set; }

    public DateTimeOffset? LastSignInAtUtc { get; set; }

    public User User { get; set; } = null!;
}
