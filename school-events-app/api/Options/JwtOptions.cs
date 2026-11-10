using System.ComponentModel.DataAnnotations;

namespace api.Options;

public sealed class JwtOptions
{
    public const string SectionName = "Authentication:Jwt";

    [Required]
    public string Issuer { get; set; } = string.Empty;

    [Required]
    public string Audience { get; set; } = string.Empty;

    [Required]
    [MinLength(32)]
    public string SigningKey { get; set; } = string.Empty;

    [Range(5, 1440)]
    public int AccessTokenLifetimeMinutes { get; set; } = 15;

    [Range(1, 90)]
    public int RefreshTokenLifetimeDays { get; set; } = 30;
}
