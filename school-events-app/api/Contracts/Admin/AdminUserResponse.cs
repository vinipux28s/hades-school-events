using api.Data.Entities;
using api.Data.Enums;

namespace api.Contracts.Admin;

public sealed record AdminUserResponse(
    Guid id,
    string email,
    string displayName,
    UserRole role,
    DateTimeOffset createdAtUtc,
    DateTimeOffset updatedAtUtc)
{
    public static AdminUserResponse FromEntity(User user) =>
        new(
            user.Id,
            user.Email,
            user.DisplayName,
            user.Role,
            user.CreatedAtUtc,
            user.UpdatedAtUtc);
}
