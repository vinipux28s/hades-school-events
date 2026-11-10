using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using api.Data.Entities;
using Microsoft.Extensions.Options;

namespace worker;

public sealed class BrevoEmailSender(
    IHttpClientFactory httpClientFactory,
    IOptionsMonitor<BrevoOptions> brevoOptions) : IEmailSender
{
    public const string HttpClientName = "brevo";

    private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly JsonSerializerOptions RequestJsonOptions = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly IHttpClientFactory _httpClientFactory = httpClientFactory;
    private readonly IOptionsMonitor<BrevoOptions> _brevoOptions = brevoOptions;

    public async Task SendAsync(
        NotificationJob job,
        User recipient,
        Guid inboxMessageId,
        string clientBaseUrl,
        CancellationToken cancellationToken)
    {
        var options = _brevoOptions.CurrentValue;
        if (!options.IsConfigured())
        {
            throw new InvalidOperationException("Brevo settings are incomplete.");
        }

        var recipientName = string.IsNullOrWhiteSpace(recipient.DisplayName)
            ? recipient.Email
            : recipient.DisplayName;
        var payload = new BrevoSendEmailRequest
        {
            Sender = new BrevoEmailAddress(options.FromName, options.FromEmail),
            To = [new BrevoEmailAddress(recipientName, recipient.Email)],
            Subject = job.Subject,
            HtmlContent = BuildHtmlBody(job, recipient, inboxMessageId, clientBaseUrl)
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "v3/smtp/email");
        request.Headers.TryAddWithoutValidation("api-key", options.ApiKey);
        request.Content = JsonContent.Create(payload, options: RequestJsonOptions);

        var client = _httpClientFactory.CreateClient(HttpClientName);
        using var response = await client.SendAsync(request, cancellationToken);
        if (response.IsSuccessStatusCode)
        {
            return;
        }

        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
        throw new BrevoEmailDeliveryException((int)response.StatusCode, responseBody);
    }

    private static string BuildHtmlBody(
        NotificationJob job,
        User recipient,
        Guid inboxMessageId,
        string clientBaseUrl)
    {
        var details = TryExtractDetails(job.PayloadJson);
        var eventTitle = details.TryGetValue("eventTitle", out var title) ? title : null;
        var startsAt = details.TryGetValue("startsAtUtc", out var startsAtUtc) ? startsAtUtc : null;
        var location = details.TryGetValue("location", out var locationValue) ? locationValue : null;
        var notificationUrl = $"{clientBaseUrl}/dashboard/activity/notification?id={inboxMessageId}";
        var logoMarkup = TryBuildLogoMarkup();

        return $"""
        <!DOCTYPE html>
        <html lang="en">
        <body style="margin:0;padding:24px;background:#f5efe6;font-family:Segoe UI,Arial,sans-serif;color:#1f2933;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td align="center">
                <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-collapse:collapse;border:1px solid #e5ded3;">
                  <tr>
                    <td style="padding:24px 28px;background:#153448;color:#ffffff;">
                      {logoMarkup}
                      <div style="margin-top:10px;font-size:28px;font-weight:700;">{EscapeHtml(job.Subject)}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:28px;">
                      <p style="margin:0 0 16px 0;font-size:16px;">Hello {EscapeHtml(string.IsNullOrWhiteSpace(recipient.DisplayName) ? recipient.Email : recipient.DisplayName)},</p>
                      <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;">{EscapeHtml(job.Body)}</p>
                      {BuildFactsTable(eventTitle, startsAt, location)}
                      <p style="margin:24px 0 0 0;">
                        <a href="{EscapeHtml(notificationUrl)}" style="display:inline-block;padding:12px 20px;background:#153448;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;">View notification</a>
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
        """;
    }

    private static string TryBuildLogoMarkup()
    {
        var logoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "Hades_White_Logo.png");
        if (!File.Exists(logoPath))
        {
            return """<div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;">Hades Events Center</div>""";
        }

        var logoBytes = File.ReadAllBytes(logoPath);
        var logoBase64 = Convert.ToBase64String(logoBytes);
        return $"""<img src="data:image/png;base64,{logoBase64}" alt="Hades" style="display:block;height:44px;width:auto;" />""";
    }

    private static Dictionary<string, string> TryExtractDetails(string payloadJson)
    {
        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty("data", out var dataElement) || dataElement.ValueKind != JsonValueKind.Object)
            {
                return [];
            }

            var details = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var property in dataElement.EnumerateObject())
            {
                if (property.Value.ValueKind == JsonValueKind.String)
                {
                    details[property.Name] = property.Value.GetString() ?? string.Empty;
                }
                else if (property.Value.ValueKind is JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False)
                {
                    details[property.Name] = property.Value.ToString();
                }
            }

            return details;
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static string BuildFactsTable(string? eventTitle, string? startsAt, string? location)
    {
        var rows = new List<string>();

        if (!string.IsNullOrWhiteSpace(eventTitle))
        {
            rows.Add(BuildRow("Event", eventTitle));
        }

        if (!string.IsNullOrWhiteSpace(startsAt))
        {
            rows.Add(BuildRow("Starts", startsAt));
        }

        if (!string.IsNullOrWhiteSpace(location))
        {
            rows.Add(BuildRow("Location", location));
        }

        if (rows.Count == 0)
        {
            return string.Empty;
        }

        return $"""
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#f8fafc;border:1px solid #dbe3ea;">
          {string.Join(Environment.NewLine, rows)}
        </table>
        """;
    }

    private static string BuildRow(string label, string value)
    {
        return $"""
        <tr>
          <td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;color:#52606d;border-bottom:1px solid #dbe3ea;">{EscapeHtml(label)}</td>
          <td style="padding:10px 14px;font-size:14px;color:#1f2933;border-bottom:1px solid #dbe3ea;">{EscapeHtml(value)}</td>
        </tr>
        """;
    }

    private static string EscapeHtml(string value)
    {
        return System.Net.WebUtility.HtmlEncode(value);
    }

    private sealed record BrevoSendEmailRequest
    {
        public required BrevoEmailAddress Sender { get; init; }

        public required IReadOnlyList<BrevoEmailAddress> To { get; init; }

        public required string Subject { get; init; }

        public required string HtmlContent { get; init; }
    }

    private sealed record BrevoEmailAddress(string Name, string Email);
}
