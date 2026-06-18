using api.Data.Entities;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace api.Data.Configurations;

public sealed class AuthenticationMethodConfiguration : IEntityTypeConfiguration<AuthenticationMethod>
{
    public void Configure(EntityTypeBuilder<AuthenticationMethod> builder)
    {
        builder.ToTable("authentication_methods");

        builder.HasKey(authenticationMethod => authenticationMethod.Id);

        builder.Property(authenticationMethod => authenticationMethod.Provider)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(authenticationMethod => authenticationMethod.ProviderSubject)
            .HasMaxLength(320);

        builder.Property(authenticationMethod => authenticationMethod.PasswordHash)
            .HasMaxLength(512);

        builder.Property(authenticationMethod => authenticationMethod.LinkedAtUtc).IsRequired();

        builder.HasIndex(authenticationMethod => new
            {
                authenticationMethod.Provider,
                authenticationMethod.ProviderSubject
            })
            .HasFilter("\"ProviderSubject\" IS NOT NULL")
            .IsUnique();

        builder.HasIndex(authenticationMethod => new
            {
                authenticationMethod.UserId,
                authenticationMethod.Provider
            })
            .IsUnique();

        builder.ToTable(tableBuilder =>
        {
            tableBuilder.HasCheckConstraint(
                "CK_AuthenticationMethods_ProviderShape",
                """
                ("Provider" = 'Password' AND "PasswordHash" IS NOT NULL AND "ProviderSubject" IS NULL)
                OR
                ("Provider" IN ('Google', 'GitHub') AND "ProviderSubject" IS NOT NULL AND "PasswordHash" IS NULL)
                """);
        });
    }
}
