using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class UpdateProductionSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities");

            migrationBuilder.AddCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities",
                sql: "(\"Provider\" = 'Local' AND \"PasswordHash\" IS NOT NULL AND \"ProviderSubject\" IS NULL)\r\nOR\r\n(\"Provider\" IN ('Google', 'GitHub') AND \"ProviderSubject\" IS NOT NULL AND \"PasswordHash\" IS NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities");

            migrationBuilder.AddCheckConstraint(
                name: "CK_UserIdentities_ProviderShape",
                table: "user_identities",
                sql: "(\"Provider\" = 'Local' AND \"PasswordHash\" IS NOT NULL AND \"ProviderSubject\" IS NULL)\nOR\n(\"Provider\" IN ('Google', 'GitHub') AND \"ProviderSubject\" IS NOT NULL AND \"PasswordHash\" IS NULL)");
        }
    }
}
