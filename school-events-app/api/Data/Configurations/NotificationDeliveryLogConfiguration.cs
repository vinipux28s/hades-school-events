using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class NotificationDeliveryLogConfiguration : IEntityTypeConfiguration<NotificationDeliveryLog>
{
    public void Configure(EntityTypeBuilder<NotificationDeliveryLog> builder)
    {
        builder.ToTable("notification_delivery_logs");

        builder.HasKey(log => log.Id);

        builder.Property(log => log.Channel)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(log => log.Subject)
            .HasMaxLength(240)
            .IsRequired();

        builder.Property(log => log.Body)
            .HasMaxLength(2000)
            .IsRequired();

        builder.Property(log => log.DeliveredAtUtc).IsRequired();

        builder.HasIndex(log => new { log.JobId, log.UserId, log.Channel }).IsUnique();
        builder.HasIndex(log => new { log.UserId, log.DeliveredAtUtc });

        builder.HasOne(log => log.Job)
            .WithMany()
            .HasForeignKey(log => log.JobId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(log => log.User)
            .WithMany()
            .HasForeignKey(log => log.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
