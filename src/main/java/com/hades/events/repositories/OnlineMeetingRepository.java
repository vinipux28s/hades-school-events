package com.hades.events.repositories;

import com.hades.events.models.OnlineMeeting;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class OnlineMeetingRepository {
    private static final RowMapper<OnlineMeeting> ROW_MAPPER = (rs, rowNum) -> {
        OnlineMeeting meeting = new OnlineMeeting();
        meeting.setId(rs.getObject("id", UUID.class));
        meeting.setEventId(rs.getObject("event_id", UUID.class));
        meeting.setRoomName(rs.getString("room_name"));
        meeting.setCreatedBy(rs.getObject("created_by", UUID.class));
        meeting.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        return meeting;
    };

    private final JdbcTemplate jdbc;

    public OnlineMeetingRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<OnlineMeeting> findByEventId(UUID eventId) {
        return jdbc.query(
                        "SELECT * FROM online_meetings WHERE event_id = ?",
                        ROW_MAPPER,
                        eventId)
                .stream()
                .findFirst();
    }

    public OnlineMeeting create(UUID eventId, String roomName, UUID createdBy) {
        OnlineMeeting meeting = new OnlineMeeting();
        meeting.setId(UUID.randomUUID());
        meeting.setEventId(eventId);
        meeting.setRoomName(roomName);
        meeting.setCreatedBy(createdBy);
        meeting.setCreatedAt(Instant.now());

        jdbc.update("""
                INSERT INTO online_meetings (id, event_id, room_name, created_by, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                meeting.getId(),
                meeting.getEventId(),
                meeting.getRoomName(),
                meeting.getCreatedBy(),
                Timestamp.from(meeting.getCreatedAt()));
        return meeting;
    }
}
