using System.ComponentModel.DataAnnotations;
using api.Data.Enums;

namespace api.Contracts.Admin;

public sealed class SetUserRoleRequest
{
    [EnumDataType(typeof(UserRole))]
    public UserRole Role { get; set; }
}
