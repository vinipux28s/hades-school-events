namespace api.Services.Auth;

public sealed record AuthenticatedUserContext(
    Guid UserId,
    string Email);
