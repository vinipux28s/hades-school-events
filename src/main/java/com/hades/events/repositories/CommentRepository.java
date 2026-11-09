package com.hades.events.repositories;

import com.hades.events.models.EventComment;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Threaded comments (task 12). */
@Repository
public class CommentRepository {
    private static final String SELECT = """
            SELECT c.*, u.display_name AS author_name
            FROM comments c
            LEFT JOIN app_users u ON u.id = c.author_id
            """;
    private static final RowMapper<EventComment> ROW_MAPPER = (rs, rowNum) -> {
        EventComment comment = new EventComment();
        comment.setId(rs.getObject("id", UUID.class));
        comment.setEventId(rs.getObject("event_id", UUID.class));
        comment.setAuthorId(rs.getObject("author_id", UUID.class));
        String authorName = rs.getString("author_name");
        comment.setAuthorName(authorName == null ? "" : authorName);
        comment.setParentId(rs.getObject("parent_id", UUID.class));
        comment.setBody(rs.getString("body"));
        comment.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        Timestamp edited = rs.getTimestamp("edited_at");
        comment.setEditedAt(edited == null ? null : edited.toInstant());
        comment.setDeleted(rs.getBoolean("deleted"));
        return comment;
    };

    private final JdbcTemplate jdbc;

    public CommentRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public EventComment save(EventComment comment) {
        int updated = jdbc.update("""
                UPDATE comments SET body = ?, edited_at = ?, deleted = ? WHERE id = ?
                """,
                comment.getBody(),
                comment.getEditedAt() == null ? null : Timestamp.from(comment.getEditedAt()),
                comment.isDeleted(),
                comment.getId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO comments (id, event_id, author_id, parent_id, body, created_at, edited_at, deleted)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    comment.getId(),
                    comment.getEventId(),
                    comment.getAuthorId(),
                    comment.getParentId(),
                    comment.getBody(),
                    Timestamp.from(comment.getCreatedAt()),
                    comment.getEditedAt() == null ? null : Timestamp.from(comment.getEditedAt()),
                    comment.isDeleted());
        }
        return comment;
    }

    public List<EventComment> findByEventId(UUID eventId) {
        return jdbc.query(
                SELECT + " WHERE c.event_id = ? ORDER BY c.created_at ASC",
                ROW_MAPPER,
                eventId);
    }

    public int countByEventId(UUID eventId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM comments WHERE event_id = ? AND deleted = FALSE",
                Integer.class,
                eventId);
        return count == null ? 0 : count;
    }

    public Optional<EventComment> findById(UUID id) {
        return jdbc.query(SELECT + " WHERE c.id = ?", ROW_MAPPER, id).stream().findFirst();
    }

    public Optional<UUID> findEventId(UUID commentId) {
        return jdbc.query("SELECT event_id FROM comments WHERE id = ?",
                (rs, n) -> rs.getObject("event_id", UUID.class), commentId).stream().findFirst();
    }
}
