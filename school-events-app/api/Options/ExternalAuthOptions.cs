namespace api.Options;

public sealed class ExternalAuthOptions
{
    public const string SectionName = "Authentication";

    public string? PublicOrigin { get; set; }

    public string WebCallbackUrl { get; set; } = "https://hades-aibest-2026.vercel.app/callback";

    public string AppCallbackUrl { get; set; } = "hades-app://auth";

    public int OAuthStateLifetimeMinutes { get; set; } = 10;

    public GoogleOAuthOptions Google { get; set; } = new();

    public OAuthProviderOptions GitHub { get; set; } = new();
}

public sealed class GoogleOAuthOptions
{
    public GoogleWebOAuthOptions Web { get; set; } = new();

    public GoogleClientOptions Desktop { get; set; } = new();

    public GoogleClientOptions Android { get; set; } = new();

    public GoogleClientOptions Ios { get; set; } = new();
}

public class GoogleClientOptions
{
    public string ClientId { get; set; } = string.Empty;
}

public sealed class GoogleWebOAuthOptions : GoogleClientOptions
{
    public string ClientSecret { get; set; } = string.Empty;
}
