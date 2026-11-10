using api.Data;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;

namespace api.Services.Auth;

public sealed class UserRoleCache(
    HybridCache cache,
    IServiceScopeFactory scopeFactory) : IUserRoleCache
{
    private static readonly HybridCacheEntryOptions EntryOptions = new()
    {
        Expiration = TimeSpan.FromMinutes(5),
        LocalCacheExpiration = TimeSpan.FromSeconds(30)
    };

    private readonly HybridCache _cache = cache;
    private readonly IServiceScopeFactory _scopeFactory = scopeFactory;

    public async Task<UserRole?> GetRoleAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _cache.GetOrCreateAsync(
            GetCacheKey(userId),
            async token =>
            {
                await using var scope = _scopeFactory.CreateAsyncScope();
                var dbContext = scope.ServiceProvider.GetRequiredService<SchoolEventsDbContext>();
                return await dbContext.Users
                    .AsNoTracking()
                    .Where(user => user.Id == userId)
                    .Select(user => (UserRole?)user.Role)
                    .SingleOrDefaultAsync(token);
            },
            EntryOptions,
            tags: null,
            cancellationToken);
    }

    public async Task RemoveAsync(Guid userId, CancellationToken cancellationToken)
    {
        await _cache.RemoveAsync(GetCacheKey(userId), cancellationToken);
    }

    private static string GetCacheKey(Guid userId) => $"user-role:{userId}";
}
