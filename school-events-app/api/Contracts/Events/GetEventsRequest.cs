using System.ComponentModel.DataAnnotations;

namespace api.Contracts.Events;

public sealed class GetEventsRequest : IValidatableObject
{
    [MaxLength(200)]
    public string? Name { get; set; }

    [MaxLength(100)]
    public string? Category { get; set; }

    public DateTimeOffset? StartDate { get; set; }

    public DateTimeOffset? EndDate { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (StartDate.HasValue && EndDate.HasValue && StartDate > EndDate)
        {
            yield return new ValidationResult(
                "StartDate must be earlier than or equal to EndDate.",
                [nameof(StartDate), nameof(EndDate)]);
        }
    }
}
