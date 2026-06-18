using api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users");

        builder.HasKey(user => user.Id);

        builder.Property(user => user.Email)
            .HasColumnType("citext")
            .HasMaxLength(320)
            .IsRequired();

        builder.Property(user => user.DisplayName)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(user => user.Role)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(user => user.CreatedAtUtc).IsRequired();
        builder.Property(user => user.UpdatedAtUtc).IsRequired();

        builder.HasIndex(user => user.Email)
            .IsUnique();

        builder.HasMany(user => user.AuthenticationMethods)
            .WithOne(authenticationMethod => authenticationMethod.User)
            .HasForeignKey(authenticationMethod => authenticationMethod.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(user => user.Bookings)
            .WithOne(booking => booking.User)
            .HasForeignKey(booking => booking.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(user => user.OrganizedEvents)
            .WithOne(schoolEvent => schoolEvent.Organizer)
            .HasForeignKey(schoolEvent => schoolEvent.OrganizerId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
