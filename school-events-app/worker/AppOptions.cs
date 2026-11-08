namespace worker;

public sealed class AppOptions
{
    public const string SectionName = "App";

    public string ClientBaseUrl { get; set; } = "http://localhost:3000";
}
