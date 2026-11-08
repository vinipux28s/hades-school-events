using api.Data.Entities;
using api.Data.Enums;

namespace api.Contracts.Notifications;

public sealed record NotificationPreferenceResponse(
    bool EmailEnabled,
    bool PushEnabled,
    bool RoleChangeNotifications,
    int[] ReminderHoursBefore,
    OrganizerStatsFrequency OrganizerStatsFrequency,
    DateTimeOffset LastStatsSentAtUtc)
{
    public static NotificationPreferenceResponse FromEntity(UserNotificationPreference preference)
    {
        return new NotificationPreferenceResponse(
            preference.EmailEnabled,
            preference.PushEnabled,
            preference.RoleChangeNotifications,
            preference.ReminderHoursBefore,
            preference.OrganizerStatsFrequency,
            preference.LastStatsSentAtUtc);
    }
}
