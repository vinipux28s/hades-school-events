using System.ComponentModel.DataAnnotations;

namespace api.Contracts.Auth;

public sealed class UpdateProfileRequest
{
    [Required]
    [MinLength(2)]
    [MaxLength(200)]
    public string DisplayName { get; set; } = string.Empty;
}
