package com.hades.events.repositories;

import com.hades.events.models.EventStatus;
import com.hades.events.models.SchoolEvent;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Combined multi-field search with sorting and pagination (task 03).
 * Empty criteria produce an unfiltered query - they never break the request.
 */
@Repository
public class EventSearchRepository {
    private static final Set<String> SORTABLE = Set.of("starts_at", "title", "category", "status", "location", "created_at");

    private final JdbcTemplate jdbc;

    public EventSearchRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public SearchPage search(String query,
                             String category,
                             String status,
                             UUID organizerId,
                             LocalDateTime from,
                             LocalDateTime to,
                             String sort,
                             String direction,
                             UUID viewerId,
                             boolean canSeeAll,
                             int page,
                             int size) {
        StringBuilder where = new StringBuilder(" WHERE deleted_at IS NULL ");
        List<Object> args = new ArrayList<>();
        if (query != null && !query.isBlank()) {
            String like = "%" + query.trim().toLowerCase() + "%";
            where.append(" AND (LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(location) LIKE ? OR LOWER(category) LIKE ?) ");
            args.add(like);
            args.add(like);
            args.add(like);
            args.add(like);
        }
        if (category != null && !category.isBlank()) {
            where.append(" AND LOWER(category) = ? ");
            args.add(category.trim().toLowerCase());
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND UPPER(status) = ? ");
            args.add(status.trim().toUpperCase());
        }
        if (organizerId != null) {
            where.append(" AND organizer_id = ? ");
            args.add(organizerId);
        }
        if (from != null) {
            where.append(" AND starts_at >= ? ");
            args.add(Timestamp.valueOf(from));
        }
        if (to != null) {
            where.append(" AND starts_at < ? ");
            args.add(Timestamp.valueOf(to));
        }
        if (!canSeeAll) {
            where.append(" AND (UPPER(status) IN ('PUBLISHED', 'CANCELLED', 'REJECTED')");
            if (viewerId != null) {
                where.append(" OR organizer_id = ?");
                args.add(viewerId);
            }
            where.append(") ");
        }

        String orderBy = sort != null && SORTABLE.contains(sort) ? sort : "starts_at";
        String dir = "desc".equalsIgnoreCase(direction) ? "DESC" : "ASC";
        String base = " FROM school_events " + where;
        Integer total = jdbc.queryForObject("SELECT COUNT(*)" + base, Integer.class, args.toArray());
        int safeSize = Math.min(Math.max(size, 1), 100);
        int safePage = Math.max(page, 0);
        String sql = "SELECT *" + base + " ORDER BY " + orderBy + " " + dir + ", title ASC LIMIT ? OFFSET ?";
        List<Object> queryArgs = new ArrayList<>(args);
        queryArgs.add(safeSize);
        queryArgs.add(safePage * safeSize);
        List<SchoolEvent> rows = jdbc.query(sql, EventRepository.ROW_MAPPER, queryArgs.toArray());
        int totalItems = total == null ? 0 : total;
        int totalPages = Math.max(1, (int) Math.ceil(totalItems / (double) safeSize));
        int displayPage = Math.min(safePage, totalPages - 1);
        return new SearchPage(rows, totalItems, displayPage, safeSize, totalPages);
    }

    public record SearchPage(
            List<SchoolEvent> items,
            int totalItems,
            int page,
            int size,
            int totalPages) {
        public boolean hasPrevious() {
            return page > 0;
        }

        public boolean hasNext() {
            return page + 1 < totalPages;
        }
    }
}
