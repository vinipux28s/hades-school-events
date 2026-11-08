using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class NotificationInboxMessageConfiguration : IEntityTypeConfiguration<NotificationInboxMessage>
{
    public void Configure(EntityTypeBuilder<NotificationInboxMessage> builder)
    {
        builder.ToTable("notification_inbox_messages");

        builder.HasKey(message => message.Id);

        builder.Property(message => message.Type)
            .HasConversion<string>()
            .HasMaxLength(64)
            .IsRequired();

        builder.Property(message => message.Subject)
            .HasMaxLength(240)
            .IsRequired();

        builder.Property(message => message.Body)
            .HasMaxLength(2000)
            .IsRequired();

        builder.Property(message => message.PayloadJson)
            .HasColumnType("jsonb")
            .HasDefaultValueSql("'{}'::jsonb")
            .IsRequired();

        builder.Property(message => message.CreatedAtUtc).IsRequired();

        builder.HasIndex(message => new { message.UserId, message.ReadAtUtc, message.CreatedAtUtc });
        builder.HasIndex(message => new { message.JobId, message.UserId });

        builder.HasOne(message => message.User)
            .WithMany()
            .HasForeignKey(message => message.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(message => message.Job)
            .WithMany()
            .HasForeignKey(message => message.JobId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
