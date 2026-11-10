using System.ComponentModel.DataAnnotations;

namespace api.Options;

public sealed class OAuthProviderOptions
{
    [Required]
    public string ClientId { get; set; } = string.Empty;

    [Required]
    public string ClientSecret { get; set; } = string.Empty;
}
