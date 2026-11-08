using System.ComponentModel.DataAnnotations;

namespace api.Options;

public sealed class SuperAdminSeedOptions
{
    public const string SectionName = "Authentication:SuperAdminSeed";

    [Required]
    [EmailAddress]
    [MaxLength(320)]
    public string Email { get; set; } = "superadmin@school-events.local";

    [Required]
    [MinLength(2)]
    [MaxLength(200)]
    public string DisplayName { get; set; } = "Seeded Super Admin";

    [MinLength(12)]
    [MaxLength(200)]
    public string? Password { get; set; }
}
