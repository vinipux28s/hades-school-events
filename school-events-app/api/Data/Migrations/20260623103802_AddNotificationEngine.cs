using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddNotificationEngine : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "notification_jobs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    EventId = table.Column<Guid>(type: "uuid", nullable: true),
                    BookingId = table.Column<Guid>(type: "uuid", nullable: true),
                    Subject = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    PayloadJson = table.Column<string>(type: "jsonb", nullable: false, defaultValueSql: "'{}'::jsonb"),
                    IdempotencyKey = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    MaxAttempts = table.Column<int>(type: "integer", nullable: false),
                    ProcessAfterUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LockedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ProcessedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastError = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notification_jobs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_notification_jobs_bookings_BookingId",
                        column: x => x.BookingId,
                        principalTable: "bookings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_notification_jobs_events_EventId",
                        column: x => x.EventId,
                        principalTable: "events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_notification_jobs_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "user_notification_preferences",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    EmailEnabled = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    PushEnabled = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    RoleChangeNotifications = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    ReminderHoursBefore = table.Column<int[]>(type: "integer[]", nullable: false, defaultValue: new[] { 2, 24 }),
                    OrganizerStatsFrequency = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false, defaultValue: "Instant"),
                    LastStatsSentAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_notification_preferences", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_user_notification_preferences_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "notification_delivery_logs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    JobId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Channel = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Subject = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    DeliveredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notification_delivery_logs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_notification_delivery_logs_notification_jobs_JobId",
                        column: x => x.JobId,
                        principalTable: "notification_jobs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_notification_delivery_logs_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "notification_inbox_messages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    JobId = table.Column<Guid>(type: "uuid", nullable: true),
                    Type = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Subject = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    PayloadJson = table.Column<string>(type: "jsonb", nullable: false, defaultValueSql: "'{}'::jsonb"),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ReadAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_notification_inbox_messages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_notification_inbox_messages_notification_jobs_JobId",
                        column: x => x.JobId,
                        principalTable: "notification_jobs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_notification_inbox_messages_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_notification_delivery_logs_JobId_UserId_Channel",
                table: "notification_delivery_logs",
                columns: new[] { "JobId", "UserId", "Channel" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_notification_delivery_logs_UserId_DeliveredAtUtc",
                table: "notification_delivery_logs",
                columns: new[] { "UserId", "DeliveredAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_notification_inbox_messages_JobId_UserId",
                table: "notification_inbox_messages",
                columns: new[] { "JobId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_notification_inbox_messages_UserId_ReadAtUtc_CreatedAtUtc",
                table: "notification_inbox_messages",
                columns: new[] { "UserId", "ReadAtUtc", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_notification_jobs_BookingId",
                table: "notification_jobs",
                column: "BookingId");

            migrationBuilder.CreateIndex(
                name: "IX_notification_jobs_EventId_Type_CreatedAtUtc",
                table: "notification_jobs",
                columns: new[] { "EventId", "Type", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_notification_jobs_IdempotencyKey",
                table: "notification_jobs",
                column: "IdempotencyKey",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_notification_jobs_Status_ProcessAfterUtc_CreatedAtUtc",
                table: "notification_jobs",
                columns: new[] { "Status", "ProcessAfterUtc", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_notification_jobs_UserId_Type_CreatedAtUtc",
                table: "notification_jobs",
                columns: new[] { "UserId", "Type", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_user_notification_preferences_ReminderHoursBefore",
                table: "user_notification_preferences",
                column: "ReminderHoursBefore")
                .Annotation("Npgsql:IndexMethod", "GIN");

            migrationBuilder.Sql(
                """
                CREATE OR REPLACE FUNCTION notify_notification_job_inserted()
                RETURNS trigger AS $$
                BEGIN
                    PERFORM pg_notify('notification_job_inserted', NEW."Id"::text);
                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER trg_notification_job_inserted
                AFTER INSERT ON notification_jobs
                FOR EACH ROW EXECUTE FUNCTION notify_notification_job_inserted();

                CREATE OR REPLACE FUNCTION notify_notification_inbox_inserted()
                RETURNS trigger AS $$
                BEGIN
                    PERFORM pg_notify('notification_inbox_inserted', NEW."UserId"::text);
                    RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER trg_notification_inbox_inserted
                AFTER INSERT ON notification_inbox_messages
                FOR EACH ROW EXECUTE FUNCTION notify_notification_inbox_inserted();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                DROP TRIGGER IF EXISTS trg_notification_inbox_inserted ON notification_inbox_messages;
                DROP FUNCTION IF EXISTS notify_notification_inbox_inserted();
                DROP TRIGGER IF EXISTS trg_notification_job_inserted ON notification_jobs;
                DROP FUNCTION IF EXISTS notify_notification_job_inserted();
                """);

            migrationBuilder.DropTable(
                name: "notification_delivery_logs");

            migrationBuilder.DropTable(
                name: "notification_inbox_messages");

            migrationBuilder.DropTable(
                name: "user_notification_preferences");

            migrationBuilder.DropTable(
                name: "notification_jobs");
        }
    }
}
