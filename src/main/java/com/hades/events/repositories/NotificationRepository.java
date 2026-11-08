package com.hades.events.repositories;

import com.hades.events.models.NotificationMessage;
import com.hades.events.models.NotificationType;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class NotificationRepository {
    private static final RowMapper<NotificationMessage> ROW_MAPPER = (rs, rowNum) -> {
        NotificationMessage notification = new NotificationMessage();
        notification.setId(rs.getObject("id", UUID.class));
        notification.setUserId(rs.getObject("user_id", UUID.class));
        notification.setEventId(rs.getObject("event_id", UUID.class));
        notification.setType(NotificationType.valueOf(rs.getString("notification_type")));
        notification.setTitle(rs.getString("title"));
        notification.setBody(rs.getString("body"));
        notification.setCreatedAt(rs.getTimestamp("created_at").toInstant());
        notification.setRead(rs.getBoolean("is_read"));
        return notification;
    };

    private final JdbcTemplate jdbc;

    public NotificationRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public NotificationMessage save(NotificationMessage notification) {
        int updated = jdbc.update("""
                UPDATE notifications
                SET user_id = ?, event_id = ?, notification_type = ?, title = ?, body = ?, created_at = ?, is_read = ?
                WHERE id = ?
                """,
                notification.getUserId(),
                notification.getEventId(),
                notification.getType().name(),
                notification.getTitle(),
                notification.getBody(),
                Timestamp.from(notification.getCreatedAt()),
                notification.isRead(),
                notification.getId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO notifications
                        (id, user_id, event_id, notification_type, title, body, created_at, is_read)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    notification.getId(),
                    notification.getUserId(),
                    notification.getEventId(),
                    notification.getType().name(),
                    notification.getTitle(),
                    notification.getBody(),
                    Timestamp.from(notification.getCreatedAt()),
                    notification.isRead());
        }
        return notification;
    }

    public List<NotificationMessage> findByUserId(UUID userId) {
        return jdbc.query(
                "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC",
                ROW_MAPPER,
                userId);
    }

    public List<NotificationMessage> findAll() {
        return jdbc.query("SELECT * FROM notifications ORDER BY created_at DESC", ROW_MAPPER);
    }

    public int markRead(UUID notificationId, UUID userId) {
        return jdbc.update("UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ? AND is_read = FALSE",
                notificationId, userId);
    }
}
