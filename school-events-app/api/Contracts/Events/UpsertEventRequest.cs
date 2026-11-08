using System.ComponentModel.DataAnnotations;
using api.Data.Enums;

namespace api.Contracts.Events;

public sealed class UpsertEventRequest : IValidatableObject
{
    [Required]
    [MinLength(2)]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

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

    public List<UpsertEventImageRequest> Images { get; set; } = [];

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

        if (Images.Count > 10)
        {
            yield return new ValidationResult(
                "You can attach up to 10 images per event.",
                [nameof(Images)]);
        }

        if (Images.Any(image => string.IsNullOrWhiteSpace(image.Url) || string.IsNullOrWhiteSpace(image.PublicId)))
        {
            yield return new ValidationResult(
                "Each event image must include both Url and PublicId.",
                [nameof(Images)]);
        }

        var duplicateIds = Images
            .Where(image => image.Id.HasValue)
            .GroupBy(image => image.Id)
            .Where(group => group.Count() > 1)
            .Select(group => group.Key)
            .ToList();

        if (duplicateIds.Count > 0)
        {
            yield return new ValidationResult(
                "Existing event images may only be referenced once.",
                [nameof(Images)]);
        }

        var duplicatePublicIds = Images
            .Select(image => image.PublicId.Trim())
            .GroupBy(publicId => publicId, StringComparer.Ordinal)
            .Where(group => group.Count() > 1)
            .Select(group => group.Key)
            .ToList();

        if (duplicatePublicIds.Count > 0)
        {
            yield return new ValidationResult(
                "Each event image must be unique.",
                [nameof(Images)]);
        }
    }
}

public sealed class UpsertEventImageRequest
{
    public Guid? Id { get; set; }

    [Required]
    [MaxLength(255)]
    public string PublicId { get; set; } = string.Empty;

    [Required]
    [MaxLength(2000)]
    public string Url { get; set; } = string.Empty;
}
