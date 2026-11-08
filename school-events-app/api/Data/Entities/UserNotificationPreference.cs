using api.Data.Enums;

namespace api.Data.Entities;

public sealed class UserNotificationPreference
{
    public Guid UserId { get; set; }

    public bool EmailEnabled { get; set; } = true;

    public bool PushEnabled { get; set; } = true;

    public bool RoleChangeNotifications { get; set; } = true;

    public int[] ReminderHoursBefore { get; set; } = [1, 2, 24];

    public OrganizerStatsFrequency OrganizerStatsFrequency { get; set; } = OrganizerStatsFrequency.Instant;

    public DateTimeOffset LastStatsSentAtUtc { get; set; }

    public User User { get; set; } = null!;
}
