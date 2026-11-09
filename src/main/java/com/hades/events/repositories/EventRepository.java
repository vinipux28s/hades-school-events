package com.hades.events.repositories;

import com.hades.events.exceptions.OptimisticLockConflictException;
import com.hades.events.models.EventStatus;
import com.hades.events.models.SchoolEvent;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class EventRepository {
    public static final RowMapper<SchoolEvent> ROW_MAPPER = (rs, rowNum) -> {
        SchoolEvent event = new SchoolEvent();
        event.setId(rs.getObject("id", UUID.class));
        event.setOrganizerId(rs.getObject("organizer_id", UUID.class));
        event.setTitle(rs.getString("title"));
        event.setDescription(rs.getString("description"));
        event.setCategory(rs.getString("category"));
        event.setStartsAt(rs.getTimestamp("starts_at").toLocalDateTime());
        event.setEndsAt(rs.getTimestamp("ends_at").toLocalDateTime());
        event.setLocation(rs.getString("location"));
        event.setCapacity(rs.getInt("capacity"));
        event.setTicketPrice(rs.getBigDecimal("ticket_price"));
        event.setStatus(EventStatus.valueOf(rs.getString("status")));
        event.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        event.setUpdatedAt(rs.getTimestamp("updated_at").toInstant());
        event.setLockVersion(rs.getLong("lock_version"));
        Timestamp deletedAt = rs.getTimestamp("deleted_at");
        event.setDeletedAt(deletedAt == null ? null : deletedAt.toInstant());
        event.setDeletedBy(rs.getObject("deleted_by", UUID.class));
        Timestamp reminder = rs.getTimestamp("reminder_sent_at");
        event.setReminderSentAt(reminder == null ? null : reminder.toInstant());
        return event;
    };

    private final JdbcTemplate jdbc;

    public EventRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public SchoolEvent insert(SchoolEvent event) {
        jdbc.update("""
                INSERT INTO school_events
                    (id, organizer_id, title, description, category, starts_at, ends_at,
                     location, capacity, ticket_price, status, created_at, updated_at,
                     lock_version, deleted_at, deleted_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                event.getId(),
                event.getOrganizerId(),
                event.getTitle(),
                event.getDescription(),
                event.getCategory(),
                Timestamp.valueOf(event.getStartsAt()),
                Timestamp.valueOf(event.getEndsAt()),
                event.getLocation(),
                event.getCapacity(),
                event.getTicketPrice(),
                event.getStatus().name(),
                Timestamp.from(event.getCreatedAt()),
                Timestamp.from(event.getUpdatedAt()),
                event.getLockVersion(),
                event.getDeletedAt() == null ? null : Timestamp.from(event.getDeletedAt()),
                event.getDeletedBy());
        return event;
    }

    /**
     * Optimistic locking (task 18): the update only succeeds when the caller saw the
     * current lock_version. Fails with OptimisticLockConflictException otherwise.
     */
    public SchoolEvent save(SchoolEvent event) {
        int updated = jdbc.update("""
                UPDATE school_events
                SET organizer_id = ?, title = ?, description = ?, category = ?, starts_at = ?, ends_at = ?,
                    location = ?, capacity = ?, ticket_price = ?, status = ?, created_at = ?, updated_at = ?,
                    deleted_at = ?, deleted_by = ?, reminder_sent_at = ?,
                    lock_version = lock_version + 1
                WHERE id = ? AND lock_version = ?
                """,
                event.getOrganizerId(),
                event.getTitle(),
                event.getDescription(),
                event.getCategory(),
                Timestamp.valueOf(event.getStartsAt()),
                Timestamp.valueOf(event.getEndsAt()),
                event.getLocation(),
                event.getCapacity(),
                event.getTicketPrice(),
                event.getStatus().name(),
                Timestamp.from(event.getCreatedAt()),
                Timestamp.from(event.getUpdatedAt()),
                event.getDeletedAt() == null ? null : Timestamp.from(event.getDeletedAt()),
                event.getDeletedBy(),
                event.getReminderSentAt() == null ? null : Timestamp.from(event.getReminderSentAt()),
                event.getId(),
                event.getLockVersion());
        if (updated == 0) {
            if (existsById(event.getId())) {
                throw new OptimisticLockConflictException(
                        "The event was changed by another user. Reload the event and try again.");
            }
            return insert(event);
        }
        event.setLockVersion(event.getLockVersion() + 1);
        return event;
    }

    public boolean existsById(UUID id) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM school_events WHERE id = ?", Integer.class, id);
        return count != null && count > 0;
    }

    public Optional<SchoolEvent> findById(UUID id) {
        return jdbc.query("SELECT * FROM school_events WHERE id = ?", ROW_MAPPER, id)
                .stream()
                .findFirst();
    }

    /** Standard listings ignore soft-deleted rows (task 15). */
    public List<SchoolEvent> findAll() {
        return jdbc.query(
                "SELECT * FROM school_events WHERE deleted_at IS NULL ORDER BY starts_at, title",
                ROW_MAPPER);
    }

    public List<SchoolEvent> filter(LocalDateTime rangeStart, LocalDateTime rangeEnd) {
        return jdbc.query(
                "SELECT * FROM school_events WHERE deleted_at IS NULL AND starts_at >= ? AND starts_at < ? ORDER BY starts_at, title",
                ROW_MAPPER,
                rangeStart,
                rangeEnd);
    }

    public List<SchoolEvent> findDeleted() {
        return jdbc.query(
                "SELECT * FROM school_events WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC",
                ROW_MAPPER);
    }

    public int countDeleted() {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM school_events WHERE deleted_at IS NOT NULL", Integer.class);
        return count == null ? 0 : count;
    }

    public int countByTitleAndStartsAt(String title, LocalDateTime startsAt) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM school_events WHERE deleted_at IS NULL AND title = ? AND starts_at = ?",
                Integer.class, title, Timestamp.valueOf(startsAt));
        return count == null ? 0 : count;
    }

    public int purge(UUID id) {
        jdbc.update("DELETE FROM notifications WHERE event_id = ?", id);
        jdbc.update("DELETE FROM event_collection_items WHERE event_id = ?", id);
        jdbc.update("DELETE FROM event_favorites WHERE event_id = ?", id);
        jdbc.update("DELETE FROM comments WHERE event_id = ?", id);
        jdbc.update("DELETE FROM attachments WHERE event_id = ?", id);
        jdbc.update("DELETE FROM online_meetings WHERE event_id = ?", id);
        jdbc.update("DELETE FROM registrations WHERE event_id = ?", id);
        jdbc.update("DELETE FROM event_decisions WHERE event_id = ?", id);
        jdbc.update("DELETE FROM event_revisions WHERE event_id = ?", id);
        jdbc.update("DELETE FROM reminder_log WHERE event_id = ?", id);
        jdbc.update("DELETE FROM overdue_log WHERE event_id = ?", id);
        return jdbc.update("DELETE FROM school_events WHERE id = ?", id);
    }
}
