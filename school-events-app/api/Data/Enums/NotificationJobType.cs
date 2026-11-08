namespace api.Data.Enums;

public enum NotificationJobType
{
    RegistrationConfirmed = 1,
    RegistrationWaitlisted = 2,
    RegistrationCancelled = 3,
    WaitlistPromoted = 4,
    EventPublished = 5,
    EventCancelled = 6,
    EventReminder = 7,
    OrganizerMilestone = 8,
    OrganizerStatsDigest = 9,
    UserRoleDemoted = 10,
    WaitlistPositionChanged = 11,
    UserRegistered = 12,
    OrganizerRegistrationAlert = 13,
    EventUpdated = 14,
    CheckInOpened = 15,
    RegistrationAttended = 16,
    RegistrationDemotedToWaitlist = 17,
    UserRoleUpdated = 18
}
