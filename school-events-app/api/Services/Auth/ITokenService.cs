using api.Contracts.Auth;
using api.Data.Entities;

namespace api.Services.Auth;

public interface ITokenService
{
    Task<AuthResponse> CreateAuthResponseAsync(User user, string refreshToken, CancellationToken cancellationToken);
}
