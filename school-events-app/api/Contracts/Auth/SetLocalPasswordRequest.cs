using System.ComponentModel.DataAnnotations;

namespace api.Contracts.Auth;

public sealed class SetLocalPasswordRequest
{
    [Required]
    [MinLength(8)]
    [MaxLength(200)]
    public string Password { get; set; } = string.Empty;
}
