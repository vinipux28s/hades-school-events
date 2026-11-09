package com.hades.events.repositories;

import com.hades.events.models.Attachment;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Attachment metadata (task 05). */
@Repository
public class AttachmentRepository {
    private static final RowMapper<Attachment> ROW_MAPPER = (rs, rowNum) -> {
        Attachment attachment = new Attachment();
        attachment.setId(rs.getObject("id", UUID.class));
        attachment.setEventId(rs.getObject("event_id", UUID.class));
        attachment.setUploaderId(rs.getObject("uploader_id", UUID.class));
        attachment.setOriginalName(rs.getString("original_name"));
        attachment.setContentType(rs.getString("content_type"));
        attachment.setSizeBytes(rs.getLong("size_bytes"));
        attachment.setStoredName(rs.getString("stored_name"));
        attachment.setUploadedAt(rs.getTimestamp("uploaded_at").toInstant());
        return attachment;
    };

    private final JdbcTemplate jdbc;

    public AttachmentRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Attachment save(Attachment attachment) {
        jdbc.update("""
                INSERT INTO attachments
                    (id, event_id, uploader_id, original_name, content_type, size_bytes, stored_name, uploaded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                attachment.getId(),
                attachment.getEventId(),
                attachment.getUploaderId(),
                attachment.getOriginalName(),
                attachment.getContentType(),
                attachment.getSizeBytes(),
                attachment.getStoredName(),
                Timestamp.from(attachment.getUploadedAt()));
        return attachment;
    }

    public List<Attachment> findByEventId(UUID eventId) {
        return jdbc.query(
                "SELECT * FROM attachments WHERE event_id = ? ORDER BY uploaded_at DESC",
                ROW_MAPPER,
                eventId);
    }

    public Optional<Attachment> findById(UUID id) {
        return jdbc.query("SELECT * FROM attachments WHERE id = ?", ROW_MAPPER, id)
                .stream()
                .findFirst();
    }

    public int delete(UUID id) {
        return jdbc.update("DELETE FROM attachments WHERE id = ?", id);
    }
}
