using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class SchoolEventConfiguration : IEntityTypeConfiguration<SchoolEvent>
{
    public void Configure(EntityTypeBuilder<SchoolEvent> builder)
    {
        builder.ToTable("events");

        builder.HasKey(schoolEvent => schoolEvent.Id);

        builder.Property(schoolEvent => schoolEvent.Title)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(schoolEvent => schoolEvent.Description)
            .HasMaxLength(4000)
            .IsRequired();

        builder.Property(schoolEvent => schoolEvent.Category)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(schoolEvent => schoolEvent.Location)
            .HasMaxLength(300);

        builder.Property(schoolEvent => schoolEvent.Capacity).IsRequired();

        builder.Property(schoolEvent => schoolEvent.IsCheckInOpen)
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(schoolEvent => schoolEvent.Status)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(schoolEvent => schoolEvent.StartsAtUtc).IsRequired();
        builder.Property(schoolEvent => schoolEvent.EndsAtUtc).IsRequired();
        builder.Property(schoolEvent => schoolEvent.CreatedAtUtc).IsRequired();
        builder.Property(schoolEvent => schoolEvent.UpdatedAtUtc).IsRequired();

        builder.HasIndex(schoolEvent => schoolEvent.Title);

        builder.HasIndex(schoolEvent => new
            {
                schoolEvent.Category,
                schoolEvent.Status,
                schoolEvent.StartsAtUtc
            });

        builder.HasIndex(schoolEvent => new
            {
                schoolEvent.OrganizerId,
                schoolEvent.Status,
                schoolEvent.StartsAtUtc
            });

        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint("CK_Events_Capacity", "\"Capacity\" > 0");
            tableBuilder.HasCheckConstraint("CK_Events_StartsBeforeEnds", "\"StartsAtUtc\" < \"EndsAtUtc\"");
        });
    }
}
