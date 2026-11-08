using api.Data.Enums;

namespace api.Services.Auth;

public interface IUserRoleCache
{
    Task<UserRole?> GetRoleAsync(Guid userId, CancellationToken cancellationToken);

    Task RemoveAsync(Guid userId, CancellationToken cancellationToken);
}
