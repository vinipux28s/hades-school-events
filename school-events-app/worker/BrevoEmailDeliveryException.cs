namespace worker;

public sealed class BrevoEmailDeliveryException : HttpRequestException
{
    public BrevoEmailDeliveryException(int statusCode, string responseBody)
        : base($"Brevo email API returned {statusCode}: {responseBody}", inner: null, statusCode: (System.Net.HttpStatusCode)statusCode)
    {
    }
}
