namespace api.Options;

public sealed class ExternalAuthOptions
{
    public const string SectionName = "Authentication";

    public string? PublicOrigin { get; set; }

    public string WebCallbackUrl { get; set; } = "https://hades-aibest-2026.vercel.app/callback";

    public string AppCallbackUrl { get; set; } = "hades-app://auth";

    public int OAuthStateLifetimeMinutes { get; set; } = 10;

    public OAuthProviderOptions Google { get; set; } = new();

    public OAuthProviderOptions GitHub { get; set; } = new();
}
