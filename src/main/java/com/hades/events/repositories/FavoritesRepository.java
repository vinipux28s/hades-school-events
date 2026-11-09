package com.hades.events.repositories;

import com.hades.events.models.SchoolEvent;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Favorites and personal collections (task 13). */
@Repository
public class FavoritesRepository {
    private static final RowMapper<SchoolEvent> EVENT_MAPPER = (rs, rowNum) -> {
        SchoolEvent event = new SchoolEvent();
        event.setId(rs.getObject("e_id", UUID.class));
        event.setOrganizerId(rs.getObject("organizer_id", UUID.class));
        event.setTitle(rs.getString("title"));
        event.setDescription(rs.getString("description"));
        event.setCategory(rs.getString("category"));
        event.setStartsAt(rs.getTimestamp("starts_at").toLocalDateTime());
        event.setEndsAt(rs.getTimestamp("ends_at").toLocalDateTime());
        event.setLocation(rs.getString("location"));
        event.setCapacity(rs.getInt("capacity"));
        event.setTicketPrice(rs.getBigDecimal("ticket_price"));
        event.setStatus(com.hades.events.models.EventStatus.valueOf(rs.getString("status")));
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

    public FavoritesRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean addFavorite(UUID userId, UUID eventId) {
        try {
            return jdbc.update(
                    "INSERT INTO event_favorites (user_id, event_id, created_at) VALUES (?, ?, ?)",
                    userId, eventId, Timestamp.from(Instant.now())) > 0;
        } catch (org.springframework.dao.DuplicateKeyException duplicate) {
            return false;
        }
    }

    public boolean removeFavorite(UUID userId, UUID eventId) {
        return jdbc.update("DELETE FROM event_favorites WHERE user_id = ? AND event_id = ?", userId, eventId) > 0;
    }

    public boolean isFavorite(UUID userId, UUID eventId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM event_favorites WHERE user_id = ? AND event_id = ?",
                Integer.class, userId, eventId);
        return count != null && count > 0;
    }

    public List<SchoolEvent> favoriteEvents(UUID userId) {
        return jdbc.query("""
                SELECT e.id AS e_id, e.organizer_id, e.title, e.description, e.category, e.starts_at, e.ends_at,
                       e.location, e.capacity, e.ticket_price, e.status, e.created_at, e.updated_at,
                       e.lock_version, e.deleted_at, e.deleted_by, e.reminder_sent_at
                FROM event_favorites f
                JOIN school_events e ON e.id = f.event_id
                WHERE f.user_id = ? AND e.deleted_at IS NULL
                ORDER BY e.starts_at, e.title
                """, EVENT_MAPPER, userId);
    }

    public UUID createCollection(UUID ownerId, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO event_collections (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)",
                id, ownerId, name, Timestamp.from(Instant.now()));
        return id;
    }

    public boolean addToCollection(UUID collectionId, UUID eventId) {
        try {
            return jdbc.update(
                    "INSERT INTO event_collection_items (collection_id, event_id, added_at) VALUES (?, ?, ?)",
                    collectionId, eventId, Timestamp.from(Instant.now())) > 0;
        } catch (org.springframework.dao.DuplicateKeyException duplicate) {
            return false;
        }
    }

    public boolean removeFromCollection(UUID collectionId, UUID eventId) {
        return jdbc.update(
                "DELETE FROM event_collection_items WHERE collection_id = ? AND event_id = ?",
                collectionId, eventId) > 0;
    }

    public record CollectionRow(UUID id, String name, int itemCount) {
    }

    public List<CollectionRow> collectionsForOwner(UUID ownerId) {
        return jdbc.query("""
                SELECT c.id, c.name, (SELECT COUNT(*) FROM event_collection_items i WHERE i.collection_id = c.id) AS item_count
                FROM event_collections c
                WHERE c.owner_id = ?
                ORDER BY c.created_at
                """,
                (rs, n) -> new CollectionRow(rs.getObject("id", UUID.class), rs.getString("name"), rs.getInt("item_count")),
                ownerId);
    }

    /** Only the owner may read or mutate a collection (checked by callers). */
    public Optional<UUID> collectionOwner(UUID collectionId) {
        return jdbc.query("SELECT owner_id FROM event_collections WHERE id = ?",
                (rs, n) -> rs.getObject("owner_id", UUID.class), collectionId).stream().findFirst();
    }

    public String collectionName(UUID collectionId) {
        return jdbc.queryForObject("SELECT name FROM event_collections WHERE id = ?", String.class, collectionId);
    }

    public Optional<UUID> findCollectionIdByName(UUID ownerId, String name) {
        return jdbc.query("SELECT id FROM event_collections WHERE owner_id = ? AND name = ?",
                (rs, n) -> rs.getObject("id", UUID.class), ownerId, name).stream().findFirst();
    }

    public List<SchoolEvent> collectionEvents(UUID collectionId) {
        return jdbc.query("""
                SELECT e.id AS e_id, e.organizer_id, e.title, e.description, e.category, e.starts_at, e.ends_at,
                       e.location, e.capacity, e.ticket_price, e.status, e.created_at, e.updated_at,
                       e.lock_version, e.deleted_at, e.deleted_by, e.reminder_sent_at
                FROM event_collection_items i
                JOIN school_events e ON e.id = i.event_id
                WHERE i.collection_id = ? AND e.deleted_at IS NULL
                ORDER BY i.added_at
                """, EVENT_MAPPER, collectionId);
    }

    public int clearEventFromFavorites(UUID eventId) {
        return jdbc.update("DELETE FROM event_favorites WHERE event_id = ?", eventId);
    }

    public List<String> collectionNamesForEvent(UUID eventId) {
        return jdbc.query("""
                SELECT c.name FROM event_collection_items i
                JOIN event_collections c ON c.id = i.collection_id
                WHERE i.event_id = ?
                """, (rs, n) -> rs.getString("name"), eventId);
    }
}
