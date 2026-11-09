package com.hades.events.repositories;

import com.hades.events.models.AuditLog;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Append-only audit log (task 02). */
@Repository
public class AuditRepository {
    private static final RowMapper<AuditLog> ROW_MAPPER = (rs, rowNum) -> {
        AuditLog log = new AuditLog();
        log.setId(rs.getObject("id", UUID.class));
        log.setOccurredAt(rs.getTimestamp("occurred_at").toInstant());
        log.setActorId(rs.getObject("actor_id", UUID.class));
        log.setActorName(rs.getString("actor_name"));
        log.setEntityType(rs.getString("entity_type"));
        log.setEntityId(rs.getObject("entity_id", UUID.class));
        log.setAction(rs.getString("action"));
        log.setDetails(rs.getString("details"));
        return log;
    };

    private final JdbcTemplate jdbc;

    public AuditRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public AuditLog append(AuditLog entry) {
        jdbc.update("""
                INSERT INTO audit_log (id, occurred_at, actor_id, actor_name, entity_type, entity_id, action, details)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                entry.getId(),
                Timestamp.from(entry.getOccurredAt()),
                entry.getActorId(),
                entry.getActorName(),
                entry.getEntityType(),
                entry.getEntityId(),
                entry.getAction(),
                entry.getDetails());
        return entry;
    }

    /** History is only read for audit-authorized users (checked in the service layer). */
    public List<AuditLog> find(UUID actorId, Instant from, Instant to, String entityType, int limit) {
        StringBuilder sql = new StringBuilder("SELECT * FROM audit_log WHERE 1 = 1");
        java.util.List<Object> args = new java.util.ArrayList<>();
        if (actorId != null) {
            sql.append(" AND actor_id = ?");
            args.add(actorId);
        }
        if (from != null) {
            sql.append(" AND occurred_at >= ?");
            args.add(Timestamp.from(from));
        }
        if (to != null) {
            sql.append(" AND occurred_at <= ?");
            args.add(Timestamp.from(to));
        }
        if (entityType != null && !entityType.isBlank()) {
            sql.append(" AND entity_type = ?");
            args.add(entityType);
        }
        sql.append(" ORDER BY occurred_at DESC LIMIT ?").append(" ");
        args.add(limit);
        return jdbc.query(sql.toString(), ROW_MAPPER, args.toArray());
    }

    public List<AuditLog> findByEntity(String entityType, UUID entityId, int limit) {
        return jdbc.query("""
                SELECT * FROM audit_log
                WHERE entity_type = ? AND entity_id = ?
                ORDER BY occurred_at DESC LIMIT ?
                """, ROW_MAPPER, entityType, entityId, limit);
    }
}
