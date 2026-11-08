namespace api.Contracts.Auth;

public sealed record ExternalChallengeResponse(
    string AuthorizationUrl,
    string State);

public sealed record ExternalLoginResult(
    AuthResponse Auth,
    api.Data.Enums.ClientPlatform Platform);
