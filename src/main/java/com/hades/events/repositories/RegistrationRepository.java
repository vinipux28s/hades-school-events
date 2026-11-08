package com.hades.events.repositories;

import com.hades.events.models.Registration;
import com.hades.events.models.RegistrationStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class RegistrationRepository {
    private static final Set<RegistrationStatus> ACTIVE_STATUSES = Set.of(
            RegistrationStatus.CONFIRMED,
            RegistrationStatus.WAITLISTED,
            RegistrationStatus.ATTENDED);

    private static final RowMapper<Registration> ROW_MAPPER = (rs, rowNum) -> {
        Registration registration = new Registration();
        registration.setId(rs.getObject("id", UUID.class));
        registration.setUserId(rs.getObject("user_id", UUID.class));
        registration.setEventId(rs.getObject("event_id", UUID.class));
        registration.setStatus(RegistrationStatus.valueOf(rs.getString("status")));
        registration.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        registration.setConfirmedAt(toInstant(rs.getTimestamp("confirmed_at")));
        registration.setCancelledAt(toInstant(rs.getTimestamp("cancelled_at")));
        return registration;
    };

    private final JdbcTemplate jdbc;

    public RegistrationRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Registration save(Registration registration) {
        int updated = jdbc.update("""
                UPDATE registrations
                SET user_id = ?, event_id = ?, status = ?, created_at = ?, confirmed_at = ?, cancelled_at = ?
                WHERE id = ?
                """,
                registration.getUserId(),
                registration.getEventId(),
                registration.getStatus().name(),
                Timestamp.from(registration.getCreatedAt()),
                timestamp(registration.getConfirmedAt()),
                timestamp(registration.getCancelledAt()),
                registration.getId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO registrations
                        (id, user_id, event_id, status, created_at, confirmed_at, cancelled_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    registration.getId(),
                    registration.getUserId(),
                    registration.getEventId(),
                    registration.getStatus().name(),
                    Timestamp.from(registration.getCreatedAt()),
                    timestamp(registration.getConfirmedAt()),
                    timestamp(registration.getCancelledAt()));
        }
        return registration;
    }

    public Optional<Registration> findById(UUID id) {
        return jdbc.query("SELECT * FROM registrations WHERE id = ?", ROW_MAPPER, id)
                .stream()
                .findFirst();
    }

    public Optional<Registration> findActiveByUserAndEvent(UUID userId, UUID eventId) {
        String placeholders = statusPlaceholders(ACTIVE_STATUSES);
        Object[] args = statusArgs(userId, eventId, ACTIVE_STATUSES);
        return jdbc.query("""
                SELECT * FROM registrations
                WHERE user_id = ? AND event_id = ? AND status IN (%s)
                LIMIT 1
                """.formatted(placeholders), ROW_MAPPER, args)
                .stream()
                .findFirst();
    }

    public List<Registration> findByUserId(UUID userId) {
        return jdbc.query(
                "SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at DESC",
                ROW_MAPPER,
                userId);
    }

    public List<Registration> findByEventId(UUID eventId) {
        return jdbc.query(
                "SELECT * FROM registrations WHERE event_id = ? ORDER BY created_at",
                ROW_MAPPER,
                eventId);
    }

    public List<Registration> findByEventAndStatus(UUID eventId, RegistrationStatus status) {
        return jdbc.query(
                "SELECT * FROM registrations WHERE event_id = ? AND status = ? ORDER BY created_at",
                ROW_MAPPER,
                eventId,
                status.name());
    }

    public long countByEventAndStatuses(UUID eventId, RegistrationStatus... statuses) {
        Set<RegistrationStatus> statusSet = Set.of(statuses);
        String placeholders = statusPlaceholders(statusSet);
        Object[] args = statusArgs(eventId, statusSet);
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM registrations WHERE event_id = ? AND status IN (" + placeholders + ")",
                Long.class,
                args);
        return count == null ? 0 : count;
    }

    private static Timestamp timestamp(Instant value) {
        return value == null ? null : Timestamp.from(value);
    }

    private static Instant toInstant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    private static String statusPlaceholders(Set<RegistrationStatus> statuses) {
        return String.join(",", statuses.stream().map(status -> "?").toList());
    }

    private static Object[] statusArgs(Object first, Set<RegistrationStatus> statuses) {
        Object[] args = new Object[statuses.size() + 1];
        args[0] = first;
        int index = 1;
        for (RegistrationStatus status : statuses) {
            args[index++] = status.name();
        }
        return args;
    }

    private static Object[] statusArgs(Object first, Object second, Set<RegistrationStatus> statuses) {
        Object[] args = new Object[statuses.size() + 2];
        args[0] = first;
        args[1] = second;
        int index = 2;
        for (RegistrationStatus status : statuses) {
            args[index++] = status.name();
        }
        return args;
    }
}
