using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateTable(
                name: "users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "citext", maxLength: 320, nullable: false),
                    DisplayName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Role = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "authentication_methods",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Provider = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ProviderSubject = table.Column<string>(type: "character varying(320)", maxLength: 320, nullable: true),
                    PasswordHash = table.Column<string>(type: "character varying(512)", maxLength: 512, nullable: true),
                    LinkedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastSignInAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_authentication_methods", x => x.Id);
                    table.CheckConstraint("CK_AuthenticationMethods_ProviderShape", "(\"Provider\" = 'Password' AND \"PasswordHash\" IS NOT NULL AND \"ProviderSubject\" IS NULL)\nOR\n(\"Provider\" IN ('Google', 'GitHub') AND \"ProviderSubject\" IS NOT NULL AND \"PasswordHash\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_authentication_methods_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "events",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrganizerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    StartsAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EndsAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Location = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    Capacity = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_events", x => x.Id);
                    table.CheckConstraint("CK_Events_Capacity", "\"Capacity\" > 0");
                    table.CheckConstraint("CK_Events_StartsBeforeEnds", "\"StartsAtUtc\" < \"EndsAtUtc\"");
                    table.ForeignKey(
                        name: "FK_events_users_OrganizerId",
                        column: x => x.OrganizerId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "bookings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    EventId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ConfirmedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    CancelledAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_bookings", x => x.Id);
                    table.CheckConstraint("CK_Bookings_CancellationTimestamp", "(\"Status\" <> 'Cancelled' AND \"CancelledAtUtc\" IS NULL)\nOR\n(\"Status\" = 'Cancelled' AND \"CancelledAtUtc\" IS NOT NULL)");
                    table.ForeignKey(
                        name: "FK_bookings_events_EventId",
                        column: x => x.EventId,
                        principalTable: "events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_bookings_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_authentication_methods_Provider_ProviderSubject",
                table: "authentication_methods",
                columns: new[] { "Provider", "ProviderSubject" },
                unique: true,
                filter: "\"ProviderSubject\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_authentication_methods_UserId_Provider",
                table: "authentication_methods",
                columns: new[] { "UserId", "Provider" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_bookings_EventId_Status_CreatedAtUtc_Id",
                table: "bookings",
                columns: new[] { "EventId", "Status", "CreatedAtUtc", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_bookings_EventId_UserId",
                table: "bookings",
                columns: new[] { "EventId", "UserId" },
                unique: true,
                filter: "\"Status\" IN ('Confirmed', 'Waitlisted')");

            migrationBuilder.CreateIndex(
                name: "IX_bookings_UserId_Status_CreatedAtUtc",
                table: "bookings",
                columns: new[] { "UserId", "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_events_OrganizerId_Status_StartsAtUtc",
                table: "events",
                columns: new[] { "OrganizerId", "Status", "StartsAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_events_Status_StartsAtUtc",
                table: "events",
                columns: new[] { "Status", "StartsAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_events_Title",
                table: "events",
                column: "Title");

            migrationBuilder.CreateIndex(
                name: "IX_users_Email",
                table: "users",
                column: "Email",
                unique: true);

            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION prevent_confirmed_booking_over_capacity()
                RETURNS trigger
                LANGUAGE plpgsql
                AS $$
                DECLARE
                    event_capacity integer;
                    confirmed_count integer;
                BEGIN
                    IF NEW."Status" <> 'Confirmed' THEN
                        RETURN NEW;
                    END IF;

                    SELECT "Capacity"
                    INTO event_capacity
                    FROM events
                    WHERE "Id" = NEW."EventId"
                    FOR UPDATE;

                    SELECT COUNT(*)
                    INTO confirmed_count
                    FROM bookings
                    WHERE "EventId" = NEW."EventId"
                      AND "Status" = 'Confirmed'
                      AND "Id" <> NEW."Id";

                    IF confirmed_count >= event_capacity THEN
                        RAISE EXCEPTION 'Event % is already full', NEW."EventId"
                            USING ERRCODE = '23514';
                    END IF;

                    RETURN NEW;
                END;
                $$;

                DROP TRIGGER IF EXISTS trg_bookings_capacity_guard ON bookings;

                CREATE TRIGGER trg_bookings_capacity_guard
                BEFORE INSERT OR UPDATE OF "Status", "EventId"
                ON bookings
                FOR EACH ROW
                EXECUTE FUNCTION prevent_confirmed_booking_over_capacity();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER IF EXISTS trg_bookings_capacity_guard ON bookings;
                DROP FUNCTION IF EXISTS prevent_confirmed_booking_over_capacity();
                """);

            migrationBuilder.DropTable(
                name: "authentication_methods");

            migrationBuilder.DropTable(
                name: "bookings");

            migrationBuilder.DropTable(
                name: "events");

            migrationBuilder.DropTable(
                name: "users");
        }
    }
}
