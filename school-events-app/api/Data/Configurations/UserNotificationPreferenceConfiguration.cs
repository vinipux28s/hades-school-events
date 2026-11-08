using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class UserNotificationPreferenceConfiguration : IEntityTypeConfiguration<UserNotificationPreference>
{
    public void Configure(EntityTypeBuilder<UserNotificationPreference> builder)
    {
        builder.ToTable("user_notification_preferences");

        builder.HasKey(preference => preference.UserId);

        builder.Property(preference => preference.EmailEnabled).HasDefaultValue(true).IsRequired();
        builder.Property(preference => preference.PushEnabled).HasDefaultValue(true).IsRequired();
        builder.Property(preference => preference.RoleChangeNotifications).HasDefaultValue(true).IsRequired();

        builder.Property(preference => preference.ReminderHoursBefore)
            .HasColumnType("integer[]")
            .HasDefaultValue(new[] { 1, 2, 24 })
            .IsRequired();

        builder.Property(preference => preference.OrganizerStatsFrequency)
            .HasConversion<string>()
            .HasMaxLength(32)
            .HasDefaultValue(Data.Enums.OrganizerStatsFrequency.Instant)
            .IsRequired();

        builder.Property(preference => preference.LastStatsSentAtUtc).IsRequired();

        builder.HasIndex(preference => preference.ReminderHoursBefore)
            .HasMethod("GIN");

        builder.HasOne(preference => preference.User)
            .WithOne()
            .HasForeignKey<UserNotificationPreference>(preference => preference.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
