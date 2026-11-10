using api.Data.Enums;

namespace api.Contracts.Auth;

public sealed record ExternalLoginCallbackRequest(
    IdentityProvider Provider,
    string Code,
    string State,
    string CallbackUri);
