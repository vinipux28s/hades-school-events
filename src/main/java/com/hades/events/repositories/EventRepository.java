package com.hades.events.repositories;

import com.hades.events.models.SchoolEvent;
import com.hades.events.models.EventStatus;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class EventRepository {
    private static final RowMapper<SchoolEvent> ROW_MAPPER = (rs, rowNum) -> {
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
        return event;
    };



    private final JdbcTemplate jdbc;

    public EventRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public SchoolEvent save(SchoolEvent event) {
        int updated = jdbc.update("""
                UPDATE school_events
                SET organizer_id = ?, title = ?, description = ?, category = ?, starts_at = ?, ends_at = ?,
                    location = ?, capacity = ?, ticket_price = ?, status = ?, created_at = ?, updated_at = ?
                WHERE id = ?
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
                event.getId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO school_events
                        (id, organizer_id, title, description, category, starts_at, ends_at,
                         location, capacity, ticket_price, status, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    Timestamp.from(event.getUpdatedAt()));
        }
        return event;
    }

    public Optional<SchoolEvent> findById(UUID id) {
        return jdbc.query("SELECT * FROM school_events WHERE id = ?", ROW_MAPPER, id)
                .stream()
                .findFirst();
    }

    public List<SchoolEvent> findAll() {
        return jdbc.query("SELECT * FROM school_events ORDER BY starts_at, title", ROW_MAPPER);
    }

    public List<SchoolEvent> filter(LocalDateTime rangeStart, LocalDateTime rangeEnd) {
        return jdbc.query(
                "SELECT * FROM school_events WHERE starts_at >= ? AND starts_at < ? ORDER BY starts_at, title",
                ROW_MAPPER,
                rangeStart,
                rangeEnd);
    }
}
