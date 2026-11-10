namespace api.Security;

public static class RoleNames
{
    public const string SuperAdmin = nameof(Data.Enums.UserRole.SuperAdmin);
    public const string OrganizerOrSuperAdmin =
        nameof(Data.Enums.UserRole.Organizer) + "," + nameof(Data.Enums.UserRole.SuperAdmin);
}
