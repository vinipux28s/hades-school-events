using api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace api.Data;

public sealed class SchoolEventsDbContext(DbContextOptions<SchoolEventsDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();

    public DbSet<UserIdentity> UserIdentities => Set<UserIdentity>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<SchoolEvent> Events => Set<SchoolEvent>();

    public DbSet<EventImage> EventImages => Set<EventImage>();

    public DbSet<Booking> Bookings => Set<Booking>();

    public DbSet<NotificationJob> NotificationJobs => Set<NotificationJob>();

    public DbSet<UserNotificationPreference> UserNotificationPreferences => Set<UserNotificationPreference>();

    public DbSet<NotificationDeliveryLog> NotificationDeliveryLogs => Set<NotificationDeliveryLog>();

    public DbSet<NotificationInboxMessage> NotificationInboxMessages => Set<NotificationInboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("citext");
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SchoolEventsDbContext).Assembly);
    }
}
