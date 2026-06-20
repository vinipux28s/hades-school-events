using System.ComponentModel.DataAnnotations;
using api.Data.Enums;

namespace api.Contracts.Events;

public sealed class UpsertEventRequest : IValidatableObject
{
    [Required]
    [MinLength(2)]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MinLength(2)]
    [MaxLength(4000)]
    public string Description { get; set; } = string.Empty;

    [Required]
    [MinLength(2)]
    [MaxLength(100)]
    public string Category { get; set; } = string.Empty;

    [Required]
    public DateTimeOffset StartsAtUtc { get; set; }

    [Required]
    public DateTimeOffset EndsAtUtc { get; set; }

    [MaxLength(300)]
    public string? Location { get; set; }

    [Range(1, int.MaxValue)]
    public int Capacity { get; set; }

    [Required]
    [EnumDataType(typeof(EventStatus))]
    public EventStatus Status { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (StartsAtUtc >= EndsAtUtc)
        {
            yield return new ValidationResult(
                "StartsAtUtc must be earlier than EndsAtUtc.",
                [nameof(StartsAtUtc), nameof(EndsAtUtc)]);
        }
    }
}
