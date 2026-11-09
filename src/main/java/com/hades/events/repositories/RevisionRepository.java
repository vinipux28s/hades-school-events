package com.hades.events.repositories;

import com.hades.events.models.EventRevision;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Revision store for event versions (task 08). */
@Repository
public class RevisionRepository {
    private static final RowMapper<EventRevision> ROW_MAPPER = (rs, rowNum) -> {
        EventRevision revision = new EventRevision();
        revision.setId(rs.getObject("id", UUID.class));
        revision.setEventId(rs.getObject("event_id", UUID.class));
        revision.setRevisionNumber(rs.getLong("revision_number"));
        revision.setSnapshot(rs.getString("snapshot"));
        revision.setChangedBy(rs.getObject("changed_by", UUID.class));
        revision.setChangedByName(rs.getString("changed_by_name"));
        revision.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        revision.setNote(rs.getString("note"));
        return revision;
    };

    private final JdbcTemplate jdbc;

    public RevisionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public EventRevision save(EventRevision revision) {
        jdbc.update("""
                INSERT INTO event_revisions
                    (id, event_id, revision_number, snapshot, changed_by, changed_by_name, created_at, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                revision.getId(),
                revision.getEventId(),
                revision.getRevisionNumber(),
                revision.getSnapshot(),
                revision.getChangedBy(),
                revision.getChangedByName(),
                Timestamp.from(revision.getCreatedAt()),
                revision.getNote());
        return revision;
    }

    public List<EventRevision> findByEventId(UUID eventId) {
        return jdbc.query(
                "SELECT * FROM event_revisions WHERE event_id = ? ORDER BY revision_number DESC",
                ROW_MAPPER,
                eventId);
    }

    public Optional<EventRevision> findLatest(UUID eventId) {
        return jdbc.query(
                "SELECT * FROM event_revisions WHERE event_id = ? ORDER BY revision_number DESC LIMIT 1",
                ROW_MAPPER,
                eventId)
                .stream()
                .findFirst();
    }

    public long nextRevisionNumber(UUID eventId) {
        Long max = jdbc.queryForObject(
                "SELECT COALESCE(MAX(revision_number), 0) FROM event_revisions WHERE event_id = ?",
                Long.class,
                eventId);
        return max == null ? 1L : max + 1L;
    }

    public Optional<EventRevision> findById(UUID revisionId) {
        return jdbc.query("SELECT * FROM event_revisions WHERE id = ?", ROW_MAPPER, revisionId)
                .stream()
                .findFirst();
    }
}
