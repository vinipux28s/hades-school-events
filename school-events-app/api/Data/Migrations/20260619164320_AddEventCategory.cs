using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddEventCategory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_events_Status_StartsAtUtc",
                table: "events");

            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "events",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "General");

            migrationBuilder.CreateIndex(
                name: "IX_events_Category_Status_StartsAtUtc",
                table: "events",
                columns: new[] { "Category", "Status", "StartsAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_events_Category_Status_StartsAtUtc",
                table: "events");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "events");

            migrationBuilder.CreateIndex(
                name: "IX_events_Status_StartsAtUtc",
                table: "events",
                columns: new[] { "Status", "StartsAtUtc" });
        }
    }
}
