using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddUserIdentityAuth : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_AuthenticationMethods_ProviderShape",
                table: "authentication_methods");

            migrationBuilder.RenameTable(
                name: "authentication_methods",
                newName: "user_identities");

            migrationBuilder.RenameIndex(
                name: "IX_authentication_methods_UserId_Provider",
                table: "user_identities",
                newName: "IX_user_identities_UserId_Provider");

            migrationBuilder.RenameIndex(
                name: "IX_authentication_methods_Provider_ProviderSubject",
                table: "user_identities",
                newName: "IX_user_identities_Provider_ProviderSubject");

            migrationBuilder.Sql("""
                UPDATE user_identities
                SET "Provider" = 'Local'
                WHERE "Provider" = 'Password';
                """);

            migrationBuilder.AddCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities",
                sql: """
                ("Provider" = 'Local' AND "PasswordHash" IS NOT NULL AND "ProviderSubject" IS NULL)
                OR
                ("Provider" IN ('Google', 'GitHub') AND "ProviderSubject" IS NOT NULL AND "PasswordHash" IS NULL)
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities");

            migrationBuilder.Sql("""
                UPDATE user_identities
                SET "Provider" = 'Password'
                WHERE "Provider" = 'Local';
                """);

            migrationBuilder.RenameIndex(
                name: "IX_user_identities_UserId_Provider",
                table: "user_identities",
                newName: "IX_authentication_methods_UserId_Provider");

            migrationBuilder.RenameIndex(
                name: "IX_user_identities_Provider_ProviderSubject",
                table: "user_identities",
                newName: "IX_authentication_methods_Provider_ProviderSubject");

            migrationBuilder.RenameTable(
                name: "user_identities",
                newName: "authentication_methods");

            migrationBuilder.AddCheckConstraint(
                name: "CK_AuthenticationMethods_ProviderShape",
                table: "authentication_methods",
                sql: """
                ("Provider" = 'Password' AND "PasswordHash" IS NOT NULL AND "ProviderSubject" IS NULL)
                OR
                ("Provider" IN ('Google', 'GitHub') AND "ProviderSubject" IS NOT NULL AND "PasswordHash" IS NULL)
                """);
        }
    }
}
