using System.ComponentModel.DataAnnotations;

namespace api.Contracts.Admin;

public sealed class PromoteUserRequest
{
    [Required]
    [EmailAddress]
    [MaxLength(320)]
    public string Email { get; set; } = string.Empty;
}
