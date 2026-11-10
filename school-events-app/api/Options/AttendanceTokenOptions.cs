using System.ComponentModel.DataAnnotations;

namespace api.Options;

public sealed class AttendanceTokenOptions
{
    public const string SectionName = "AttendanceTokens";

    [Required]
    public string Issuer { get; set; } = "school-events-attendance";

    [Required]
    public string Audience { get; set; } = "school-events-scanner";

    [Required]
    [MinLength(32)]
    public string SigningKey { get; set; } = string.Empty;

    [Range(30, 300)]
    public int TimeWindowSeconds { get; set; } = 30;

    [Range(60, 300)]
    public int AllowedClockDriftSeconds { get; set; } = 60;
}
