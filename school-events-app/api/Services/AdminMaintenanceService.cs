using api.Data;
using api.Data.Enums;
using Microsoft.EntityFrameworkCore;

namespace api.Services;

public sealed record AdminInvalidRecord(string Type, Guid Id, string Reason, DateTimeOffset CreatedAtUtc);
public sealed record AdminExpiredSession(
    Guid Id, string UserName, string UserEmail, DateTimeOffset CreatedAtUtc, DateTimeOffset ExpiresAtUtc);
public sealed record AdminMaintenanceReport(
    IReadOnlyList<AdminInvalidRecord> InvalidRecords,
    IReadOnlyList<AdminExpiredSession> ExpiredSessions);

public sealed class AdminMaintenanceService(SchoolEventsDbContext db, TimeProvider clock)
{
    public async Task<AdminMaintenanceReport> GetReportAsync(CancellationToken ct)
    {
        var invalid = new List<AdminInvalidRecord>();
        var events = await db.Events.AsNoTracking()
            .Where(e => e.Title == "" || e.Category == "" || e.Capacity <= 0 || e.StartsAtUtc >= e.EndsAtUtc)
            .Select(e => new { e.Id, e.Title, e.Category, e.Capacity, e.StartsAtUtc, e.EndsAtUtc, e.CreatedAtUtc })
            .ToListAsync(ct);
        invalid.AddRange(events.Select(e => new AdminInvalidRecord("Event", e.Id,
            e.Title == "" ? "Empty title" : e.Category == "" ? "Empty category" :
            e.Capacity <= 0 ? "Capacity must be positive" : "End must be after start", e.CreatedAtUtc)));

        var bookings = await db.Bookings.AsNoTracking()
            .Where(b => (b.Status == BookingStatus.Cancelled) != (b.CancelledAtUtc != null)
                || (b.Status == BookingStatus.Confirmed && b.ConfirmedAtUtc == null))
            .Select(b => new { b.Id, b.Status, b.CancelledAtUtc, b.ConfirmedAtUtc, b.CreatedAtUtc })
            .ToListAsync(ct);
        invalid.AddRange(bookings.Select(b => new AdminInvalidRecord("Booking", b.Id,
            b.Status == BookingStatus.Cancelled ? "Cancellation timestamp is missing" :
            b.CancelledAtUtc != null ? "Unexpected cancellation timestamp" : "Confirmation timestamp is missing",
            b.CreatedAtUtc)));

        var identities = await db.UserIdentities.AsNoTracking()
            .Where(i => (i.Provider == IdentityProvider.Local && (i.PasswordHash == null || i.ProviderSubject != null))
                || (i.Provider != IdentityProvider.Local && (i.ProviderSubject == null || i.ProviderSubject == "" || i.PasswordHash != null)))
            .Select(i => new { i.Id, i.Provider, i.LinkedAtUtc })
            .ToListAsync(ct);
        invalid.AddRange(identities.Select(i => new AdminInvalidRecord("User identity", i.Id,
            i.Provider == IdentityProvider.Local ? "Invalid local identity fields" : "Invalid external identity fields",
            i.LinkedAtUtc)));

        var jobs = await db.NotificationJobs.AsNoTracking()
            .Where(j => j.Subject == "" || j.IdempotencyKey == "" || j.MaxAttempts <= 0
                || j.Attempts < 0 || j.Attempts > j.MaxAttempts || j.UpdatedAtUtc < j.CreatedAtUtc)
            .Select(j => new { j.Id, j.Subject, j.IdempotencyKey, j.MaxAttempts, j.Attempts, j.CreatedAtUtc, j.UpdatedAtUtc })
            .ToListAsync(ct);
        invalid.AddRange(jobs.Select(j => new AdminInvalidRecord("Notification", j.Id,
            j.Subject == "" ? "Empty subject" : j.IdempotencyKey == "" ? "Empty idempotency key" :
            j.MaxAttempts <= 0 ? "Maximum attempts must be positive" : j.Attempts < 0 ? "Negative attempt count" :
            j.Attempts > j.MaxAttempts ? "Attempts exceed maximum" : "Update time precedes creation", j.CreatedAtUtc)));

        var now = clock.GetUtcNow();
        var expired = await db.RefreshTokens.AsNoTracking()
            .Where(t => t.ExpiresAtUtc <= now)
            .OrderByDescending(t => t.ExpiresAtUtc)
            .Select(t => new AdminExpiredSession(t.Id, t.User.DisplayName, t.User.Email, t.CreatedAtUtc, t.ExpiresAtUtc))
            .ToListAsync(ct);
        return new(invalid, expired);
    }
}
