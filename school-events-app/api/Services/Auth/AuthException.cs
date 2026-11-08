using System.Net;

namespace api.Services.Auth;

public sealed class AuthException(string message, HttpStatusCode statusCode) : Exception(message)
{
    public HttpStatusCode StatusCode { get; } = statusCode;
}
