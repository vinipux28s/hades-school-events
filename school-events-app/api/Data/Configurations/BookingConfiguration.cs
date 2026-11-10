using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class BookingConfiguration : IEntityTypeConfiguration<Booking>
{
    public void Configure(EntityTypeBuilder<Booking> builder)
    {
        builder.ToTable("bookings");

        builder.HasKey(booking => booking.Id);

        builder.Property(booking => booking.Status)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(booking => booking.CreatedAtUtc).IsRequired();

        builder.HasIndex(booking => new
            {
                booking.EventId,
                booking.UserId
            })
            .HasFilter("\"Status\" IN ('Confirmed', 'Waitlisted', 'Attended')")
            .IsUnique();

        builder.HasIndex(booking => new
            {
                booking.EventId,
                booking.Status,
                booking.CreatedAtUtc,
                booking.Id
            });

        builder.HasIndex(booking => new
            {
                booking.UserId,
                booking.Status,
                booking.CreatedAtUtc
            });

        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint(
                "CK_Bookings_CancellationTimestamp",
                """
                ("Status" <> 'Cancelled' AND "CancelledAtUtc" IS NULL)
                OR
                ("Status" = 'Cancelled' AND "CancelledAtUtc" IS NOT NULL)
                """);
        });
    }
}
