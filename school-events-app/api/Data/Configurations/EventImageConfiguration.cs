using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class EventImageConfiguration : IEntityTypeConfiguration<EventImage>
{
    public void Configure(EntityTypeBuilder<EventImage> builder)
    {
        builder.ToTable("event_images");

        builder.HasKey(eventImage => eventImage.Id);

        builder.Property(eventImage => eventImage.PublicId)
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(eventImage => eventImage.Url)
            .HasMaxLength(2000)
            .IsRequired();

        builder.Property(eventImage => eventImage.SortOrder)
            .IsRequired();

        builder.Property(eventImage => eventImage.CreatedAtUtc)
            .IsRequired();

        builder.HasIndex(eventImage => eventImage.PublicId)
            .IsUnique();

        builder.HasIndex(eventImage => new
            {
                eventImage.EventId,
                eventImage.SortOrder
            });

        builder.HasOne(eventImage => eventImage.Event)
            .WithMany(schoolEvent => schoolEvent.Images)
            .HasForeignKey(eventImage => eventImage.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint("CK_EventImages_SortOrder", "\"SortOrder\" >= 0");
        });
    }
}
