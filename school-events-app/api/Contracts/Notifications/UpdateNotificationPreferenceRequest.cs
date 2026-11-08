using api.Data.Enums;

namespace api.Contracts.Notifications;

public sealed record UpdateNotificationPreferenceRequest(
    bool EmailEnabled,
    bool PushEnabled,
    bool RoleChangeNotifications,
    int[] ReminderHoursBefore,
    OrganizerStatsFrequency OrganizerStatsFrequency);
