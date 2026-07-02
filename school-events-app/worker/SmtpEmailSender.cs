using System.Text.Json;
using api.Data.Entities;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace worker;

public sealed class SmtpEmailSender(IOptionsMonitor<SmtpOptions> smtpOptions) : IEmailSender
{
    private const string LogoContentId = "logo_img";
    private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web);
    private readonly IOptionsMonitor<SmtpOptions> _smtpOptions = smtpOptions;

    public async Task SendAsync(
        NotificationJob job,
        User recipient,
        Guid inboxMessageId,
        string clientBaseUrl,
        CancellationToken cancellationToken)
    {
        var options = _smtpOptions.CurrentValue;
        if (!options.IsConfigured())
        {
            throw new InvalidOperationException("SMTP settings are incomplete.");
        }

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(options.FromName, options.FromEmail));
        message.To.Add(new MailboxAddress(
            string.IsNullOrWhiteSpace(recipient.DisplayName) ? recipient.Email : recipient.DisplayName,
            recipient.Email));
        message.Subject = job.Subject;
        var logoPath = TryResolveLogoPath();

        var bodyBuilder = new BodyBuilder
        {
            HtmlBody = BuildHtmlBody(job, recipient, inboxMessageId, clientBaseUrl, logoPath)
        };

        if (logoPath is not null)
        {
            var logo = bodyBuilder.LinkedResources.Add(logoPath);
            logo.ContentId = LogoContentId;
            logo.ContentType.MediaType = "image";
            logo.ContentType.MediaSubtype = "png";
            logo.ContentDisposition = new ContentDisposition(ContentDisposition.Inline);
        }

        message.Body = bodyBuilder.ToMessageBody();

        using var client = new SmtpClient();
        await client.ConnectAsync(options.Host, options.Port, SecureSocketOptions.StartTls, cancellationToken);
        await client.AuthenticateAsync(options.Username, options.Password, cancellationToken);
        await client.SendAsync(message, cancellationToken);
        await client.DisconnectAsync(true, cancellationToken);
    }

    private static string BuildHtmlBody(
        NotificationJob job,
        User recipient,
        Guid inboxMessageId,
        string clientBaseUrl,
        string? logoPath)
    {
        var details = TryExtractDetails(job.PayloadJson);
        var eventTitle = details.TryGetValue("eventTitle", out var title) ? title : null;
        var startsAt = details.TryGetValue("startsAtUtc", out var startsAtUtc) ? startsAtUtc : null;
        var location = details.TryGetValue("location", out var locationValue) ? locationValue : null;
        var notificationUrl = $"{clientBaseUrl}/dashboard/activity/notification?id={inboxMessageId}";
        var logoMarkup = logoPath is null
            ? """<div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;">Hades Events Center</div>"""
            : $"""<img src="cid:{LogoContentId}" alt="Hades" style="display:block;height:44px;width:auto;" />""";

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

    private static string? TryResolveLogoPath()
    {
        var logoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "Hades_White_Logo.png");
        return File.Exists(logoPath) ? logoPath : null;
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
}
