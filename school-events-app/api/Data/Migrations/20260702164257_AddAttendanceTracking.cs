using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddAttendanceTracking : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bookings_EventId_UserId",
                table: "bookings");

            migrationBuilder.AddColumn<bool>(
                name: "IsCheckInOpen",
                table: "events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_bookings_EventId_UserId",
                table: "bookings",
                columns: new[] { "EventId", "UserId" },
                unique: true,
                filter: "\"Status\" IN ('Confirmed', 'Waitlisted', 'Attended')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bookings_EventId_UserId",
                table: "bookings");

            migrationBuilder.DropColumn(
                name: "IsCheckInOpen",
                table: "events");

            migrationBuilder.CreateIndex(
                name: "IX_bookings_EventId_UserId",
                table: "bookings",
                columns: new[] { "EventId", "UserId" },
                unique: true,
                filter: "\"Status\" IN ('Confirmed', 'Waitlisted')");
        }
    }
}
