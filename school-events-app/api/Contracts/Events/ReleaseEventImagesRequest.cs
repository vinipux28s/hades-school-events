using System.ComponentModel.DataAnnotations;

namespace api.Contracts.Events;

public sealed class ReleaseEventImagesRequest : IValidatableObject
{
    public List<string> PublicIds { get; set; } = [];

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (PublicIds.Count > 10)
        {
            yield return new ValidationResult(
                "You can release up to 10 images at once.",
                [nameof(PublicIds)]);
        }
    }
}
