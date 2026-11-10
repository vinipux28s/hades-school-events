using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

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
            .HasConversion(new ValueConverter<UserRole, string>(
                role => role.ToString(),
                role => role == "Admin" ? UserRole.Organizer : Enum.Parse<UserRole>(role)))
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(user => user.CreatedAtUtc).IsRequired();
        builder.Property(user => user.UpdatedAtUtc).IsRequired();

        builder.HasIndex(user => user.Email)
            .IsUnique();

        builder.HasMany(user => user.Identities)
            .WithOne(userIdentity => userIdentity.User)
            .HasForeignKey(userIdentity => userIdentity.UserId)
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
