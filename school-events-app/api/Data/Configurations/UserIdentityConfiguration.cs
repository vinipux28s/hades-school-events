using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class UserIdentityConfiguration : IEntityTypeConfiguration<UserIdentity>
{
    public void Configure(EntityTypeBuilder<UserIdentity> builder)
    {
        builder.ToTable("user_identities");

        builder.HasKey(userIdentity => userIdentity.Id);

        builder.Property(userIdentity => userIdentity.Provider)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(userIdentity => userIdentity.ProviderSubject)
            .HasMaxLength(320);

        builder.Property(userIdentity => userIdentity.PasswordHash)
            .HasMaxLength(512);

        builder.Property(userIdentity => userIdentity.LinkedAtUtc).IsRequired();

        builder.HasIndex(userIdentity => new
            {
                userIdentity.Provider,
                userIdentity.ProviderSubject
            })
            .HasFilter("\"ProviderSubject\" IS NOT NULL")
            .IsUnique();

        builder.HasIndex(userIdentity => new
            {
                userIdentity.UserId,
                userIdentity.Provider
            })
            .IsUnique();

        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint(
                "CK_UserIdentities_ProviderShape",
                """
                ("Provider" = 'Local' AND "PasswordHash" IS NOT NULL AND "ProviderSubject" IS NULL)
                OR
                ("Provider" IN ('Google', 'GitHub') AND "ProviderSubject" IS NOT NULL AND "PasswordHash" IS NULL)
                """);
        });
    }
}
