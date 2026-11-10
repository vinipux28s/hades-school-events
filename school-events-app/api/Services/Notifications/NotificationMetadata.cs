using api.Data.Enums;

namespace api.Services.Notifications;

public static class NotificationMetadata
{
    public static string IconFor(NotificationJobType type)
    {
        return type switch
        {
            NotificationJobType.RegistrationConfirmed => "party-popper",
            NotificationJobType.RegistrationWaitlisted => "hourglass",
            NotificationJobType.WaitlistPromoted => "rocket",
            NotificationJobType.UserRoleDemoted => "shield-alert",
            NotificationJobType.UserRoleUpdated => "shield-alert",
            NotificationJobType.EventCancelled => "calendar-x",
            NotificationJobType.EventUpdated => "calendar-sync",
            NotificationJobType.EventReminder => "bell",
            NotificationJobType.OrganizerRegistrationAlert => "user-round-plus",
            NotificationJobType.OrganizerMilestone => "chart-spline",
            NotificationJobType.OrganizerStatsDigest => "chart-no-axes-combined",
            NotificationJobType.WaitlistPositionChanged => "list-ordered",
            NotificationJobType.CheckInOpened => "scan-qr-code",
            NotificationJobType.RegistrationAttended => "badge-check",
            NotificationJobType.RegistrationDemotedToWaitlist => "arrow-down-wide-narrow",
            _ => "bell"
        };
    }
}
