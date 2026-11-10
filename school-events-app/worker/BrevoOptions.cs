namespace worker;

public sealed class BrevoOptions
{
    public const string SectionName = "Brevo";

    public string ApiKey { get; set; } = string.Empty;

    public string FromEmail { get; set; } = string.Empty;

    public string FromName { get; set; } = "Hades Events Center";

    public bool IsConfigured()
    {
        return !string.IsNullOrWhiteSpace(ApiKey)
            && !string.IsNullOrWhiteSpace(FromEmail);
    }
}
