package com.hades.events.repositories;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Workflow decision history + reminder run log (tasks 09 and 10). */
@Repository
public class DecisionRepository {
    private final JdbcTemplate jdbc;

    public DecisionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insertDecision(UUID id, UUID eventId, UUID actorId, String actorName,
                               String fromStatus, String toStatus, Instant decidedAt) {
        jdbc.update("""
                INSERT INTO event_decisions (id, event_id, actor_id, actor_name, from_status, to_status, decided_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, eventId, actorId, actorName, fromStatus, toStatus, Timestamp.from(decidedAt));
    }

    public List<DecisionRow> findByEventId(UUID eventId, int limit) {
        return jdbc.query("""
                SELECT d.*, u.display_name AS actor
                FROM event_decisions d
                LEFT JOIN app_users u ON u.id = d.actor_id
                WHERE d.event_id = ?
                ORDER BY d.decided_at DESC
                LIMIT ?
                """,
                (rs, n) -> new DecisionRow(
                        rs.getObject("id", UUID.class),
                        rs.getString("from_status"),
                        rs.getString("to_status"),
                        rs.getObject("actor_id", UUID.class),
                        rs.getString("actor") == null ? rs.getString("actor_name") : rs.getString("actor"),
                        rs.getTimestamp("decided_at").toInstant()),
                eventId, limit);
    }

    public record DecisionRow(UUID id, String fromStatus, String toStatus, UUID actorId, String actorName, Instant decidedAt) {
    }

    /** Insert-only log keyed to prevent duplicates (unique index on event_id). */
    public boolean insertReminder(UUID id, UUID eventId, UUID notificationId, String runner, Instant sentAt) {
        try {
            return jdbc.update("""
                    INSERT INTO reminder_log (id, event_id, sent_at, notification_id, runner)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    id, eventId, Timestamp.from(sentAt), notificationId, runner) > 0;
        } catch (org.springframework.dao.DuplicateKeyException duplicate) {
            return false;
        }
    }

    public boolean reminderAlreadySent(UUID eventId) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM reminder_log WHERE event_id = ?", Integer.class, eventId);
        return count != null && count > 0;
    }

    public long countReminders() {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM reminder_log", Long.class);
        return count == null ? 0L : count;
    }

    public List<UUID> reminderCandidates(Instant windowStart, Instant windowEnd, int limit) {
        return jdbc.query("""
                SELECT e.id
                FROM school_events e
                WHERE e.status = 'PUBLISHED'
                  AND e.deleted_at IS NULL
                  AND e.starts_at >= ?
                  AND e.starts_at <= ?
                  AND (SELECT COUNT(*) FROM reminder_log r WHERE r.event_id = e.id) = 0
                ORDER BY e.starts_at
                LIMIT ?
                """,
                (rs, n) -> rs.getObject("id", UUID.class),
                Timestamp.from(windowStart),
                Timestamp.from(windowEnd),
                limit);
    }

    /** Published events whose end time has passed and that were not processed yet (task 10). */
    public List<UUID> overdueCandidates(Instant now, int limit) {
        return jdbc.query("""
                SELECT e.id
                FROM school_events e
                WHERE e.status = 'PUBLISHED'
                  AND e.deleted_at IS NULL
                  AND e.ends_at < ?
                  AND (SELECT COUNT(*) FROM overdue_log o WHERE o.event_id = e.id) = 0
                ORDER BY e.ends_at
                LIMIT ?
                """,
                (rs, n) -> rs.getObject("id", UUID.class),
                Timestamp.from(now),
                limit);
    }

    /** Insert-only overdue marker; repeated runs are idempotent. */
    public boolean markOverdueProcessed(UUID eventId, Instant processedAt) {
        try {
            return jdbc.update("""
                    INSERT INTO overdue_log (event_id, processed_at) VALUES (?, ?)
                    """, eventId, Timestamp.from(processedAt)) > 0;
        } catch (org.springframework.dao.DuplicateKeyException duplicate) {
            return false;
        }
    }
}
