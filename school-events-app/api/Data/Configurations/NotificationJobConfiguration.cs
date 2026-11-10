using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class NotificationJobConfiguration : IEntityTypeConfiguration<NotificationJob>
{
    public void Configure(EntityTypeBuilder<NotificationJob> builder)
    {
        builder.ToTable("notification_jobs");

        builder.HasKey(job => job.Id);

        builder.Property(job => job.Type)
            .HasConversion<string>()
            .HasMaxLength(64)
            .IsRequired();

        builder.Property(job => job.Status)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(job => job.Subject)
            .HasMaxLength(240)
            .IsRequired();

        builder.Property(job => job.Body)
            .HasMaxLength(2000)
            .IsRequired();

        builder.Property(job => job.PayloadJson)
            .HasColumnType("jsonb")
            .HasDefaultValueSql("'{}'::jsonb")
            .IsRequired();

        builder.Property(job => job.IdempotencyKey)
            .HasMaxLength(240)
            .IsRequired();

        builder.Property(job => job.ProcessAfterUtc).IsRequired();
        builder.Property(job => job.CreatedAtUtc).IsRequired();
        builder.Property(job => job.UpdatedAtUtc).IsRequired();

        builder.Property(job => job.LastError)
            .HasMaxLength(2000);

        builder.HasIndex(job => job.IdempotencyKey).IsUnique();
        builder.HasIndex(job => new { job.Status, job.ProcessAfterUtc, job.CreatedAtUtc });
        builder.HasIndex(job => new { job.EventId, job.Type, job.CreatedAtUtc });
        builder.HasIndex(job => new { job.UserId, job.Type, job.CreatedAtUtc });

        builder.HasOne(job => job.User)
            .WithMany()
            .HasForeignKey(job => job.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(job => job.Event)
            .WithMany()
            .HasForeignKey(job => job.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(job => job.Booking)
            .WithMany()
            .HasForeignKey(job => job.BookingId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
