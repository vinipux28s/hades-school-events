package com.hades.events.services;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.stereotype.Service;

/** Statistics dashboard (task 11): aggregating SQL -> DTO. */
@Service
public class StatisticsService {
    private final StatisticsRepository repository;

    public StatisticsService(StatisticsRepository repository) {
        this.repository = repository;
    }

    public StatsDashboard dashboard(LocalDateTime from, LocalDateTime to) {
        List<CountRow> byStatus = repository.countByStatus(from, to);
        List<CategoryRow> byCategory = repository.categoryBreakdown(from, to);
        List<PeriodRow> byPeriod = repository.periodBreakdown(from, to);
        long totalEvents = byStatus.stream().mapToLong(CountRow::count).sum();
        long confirmed = repository.countRegistrations(from, to, "CONFIRMED");
        long attended = repository.countRegistrations(from, to, "ATTENDED");
        long waitlisted = repository.countRegistrations(from, to, "WAITLISTED");
        long cancelled = repository.countRegistrations(from, to, "CANCELLED");
        BigDecimal revenue = repository.revenue(from, to);
        return new StatsDashboard(byStatus, byCategory, byPeriod, totalEvents, confirmed, attended, waitlisted, cancelled,
                revenue == null ? BigDecimal.ZERO : revenue);
    }

    public record CountRow(String status, long count) {
    }

    public record CategoryRow(String category, long events, long registrations) {
    }

    public record PeriodRow(String period, long events, long registrations) {
    }

    public record StatsDashboard(
            List<CountRow> byStatus,
            List<CategoryRow> byCategory,
            List<PeriodRow> byPeriod,
            long totalEvents,
            long confirmedRegistrations,
            long attendedRegistrations,
            long waitlistedRegistrations,
            long cancelledRegistrations,
            BigDecimal revenue) {

        public long statusCount(String status) {
            return byStatus.stream()
                    .filter(row -> row.status().equalsIgnoreCase(status))
                    .mapToLong(CountRow::count)
                    .findFirst()
                    .orElse(0);
        }

        public long categoryEventCount(String category) {
            return byCategory.stream()
                    .filter(row -> row.category().equalsIgnoreCase(category))
                    .mapToLong(CategoryRow::events)
                    .findFirst()
                    .orElse(0);
        }

        public long percentFilled() {
            long publishedSeats = statusCount("PUBLISHED") + statusCount("DRAFT") + statusCount("REVIEW")
                    + statusCount("REJECTED");
            if (publishedSeats == 0) {
                return 0;
            }
            return (confirmedRegistrations * 100) / Math.max(1, publishedSeats);
        }
    }
}

@Repository
class StatisticsRepository {
    private final JdbcTemplate jdbc;

    StatisticsRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    List<StatisticsService.CountRow> countByStatus(LocalDateTime from, LocalDateTime to) {
        StringBuilder sql = new StringBuilder(
                "SELECT status, COUNT(*) AS total FROM school_events WHERE deleted_at IS NULL ");
        List<Object> args = new java.util.ArrayList<>();
        if (from != null) {
            sql.append(" AND created_at >= ? ");
            args.add(java.sql.Timestamp.valueOf(from));
        }
        if (to != null) {
            sql.append(" AND created_at < ? ");
            args.add(java.sql.Timestamp.valueOf(to));
        }
        sql.append(" GROUP BY status ORDER BY total DESC");
        return jdbc.query(sql.toString(),
                (rs, n) -> new StatisticsService.CountRow(rs.getString("status"), rs.getLong("total")),
                args.toArray());
    }

    List<StatisticsService.CategoryRow> categoryBreakdown(LocalDateTime from, LocalDateTime to) {
        StringBuilder sql = new StringBuilder("""
                SELECT e.category AS category,
                       COUNT(DISTINCT e.id) AS events,
                       (SELECT COUNT(*) FROM registrations r JOIN school_events e2 ON e2.id = r.event_id
                        WHERE r.status IN ('CONFIRMED', 'ATTENDED')
                          AND e2.category = e.category AND e2.deleted_at IS NULL) AS registrations
                FROM school_events e
                WHERE e.deleted_at IS NULL
                """);
        List<Object> args = new java.util.ArrayList<>();
        if (from != null) {
            sql.append(" AND e.created_at >= ? ");
            args.add(java.sql.Timestamp.valueOf(from));
        }
        if (to != null) {
            sql.append(" AND e.created_at < ? ");
            args.add(java.sql.Timestamp.valueOf(to));
        }
        sql.append(" GROUP BY e.category ORDER BY events DESC");
        return jdbc.query(sql.toString(),
                (rs, n) -> new StatisticsService.CategoryRow(
                        rs.getString("category"), rs.getLong("events"), rs.getLong("registrations")),
                args.toArray());
    }

    /** Monthly event + registration counts for the period chart (task 11). */
    List<StatisticsService.PeriodRow> periodBreakdown(LocalDateTime from, LocalDateTime to) {
        Map<String, long[]> buckets = new java.util.TreeMap<>();
        collectPeriodCounts(buckets, 0, """
                SELECT FORMATDATETIME(created_at, 'yyyy-MM') AS period, COUNT(*) AS total
                FROM school_events WHERE deleted_at IS NULL
                """, from, to);
        collectPeriodCounts(buckets, 1, """
                SELECT FORMATDATETIME(e.created_at, 'yyyy-MM') AS period, COUNT(*) AS total
                FROM registrations r JOIN school_events e ON e.id = r.event_id
                WHERE e.deleted_at IS NULL AND r.status IN ('CONFIRMED', 'ATTENDED')
                """, from, to);
        return buckets.entrySet().stream()
                .map(entry -> new StatisticsService.PeriodRow(
                        entry.getKey(), entry.getValue()[0], entry.getValue()[1]))
                .toList();
    }

    private void collectPeriodCounts(Map<String, long[]> buckets, int slot, String base,
                                     LocalDateTime from, LocalDateTime to) {
        StringBuilder sql = new StringBuilder(base);
        List<Object> args = new java.util.ArrayList<>();
        String column = slot == 0 ? "created_at" : "e.created_at";
        if (from != null) {
            sql.append(" AND ").append(column).append(" >= ? ");
            args.add(java.sql.Timestamp.valueOf(from));
        }
        if (to != null) {
            sql.append(" AND ").append(column).append(" < ? ");
            args.add(java.sql.Timestamp.valueOf(to));
        }
        sql.append(" GROUP BY period ORDER BY period");
        jdbc.query(sql.toString(), rs -> {
            String period = rs.getString("period");
            buckets.computeIfAbsent(period, key -> new long[2])[slot] = rs.getLong("total");
        }, args.toArray());
    }

    long countRegistrations(LocalDateTime from, LocalDateTime to, String status) {        StringBuilder sql = new StringBuilder("""
                SELECT COUNT(*) FROM registrations r
                JOIN school_events e ON e.id = r.event_id
                WHERE e.deleted_at IS NULL AND r.status = ?
                """);
        List<Object> args = new java.util.ArrayList<>();
        args.add(status);
        if (from != null) {
            sql.append(" AND r.created_at >= ? ");
            args.add(java.sql.Timestamp.valueOf(from));
        }
        if (to != null) {
            sql.append(" AND r.created_at < ? ");
            args.add(java.sql.Timestamp.valueOf(to));
        }
        Long count = jdbc.queryForObject(sql.toString(), Long.class, args.toArray());
        return count == null ? 0 : count;
    }

    BigDecimal revenue(LocalDateTime from, LocalDateTime to) {
        StringBuilder sql = new StringBuilder("""
                SELECT COALESCE(SUM(e.ticket_price), 0) FROM registrations r
                JOIN school_events e ON e.id = r.event_id
                WHERE e.deleted_at IS NULL AND r.status IN ('CONFIRMED', 'ATTENDED')
                """);
        List<Object> args = new java.util.ArrayList<>();
        if (from != null) {
            sql.append(" AND r.created_at >= ? ");
            args.add(java.sql.Timestamp.valueOf(from));
        }
        if (to != null) {
            sql.append(" AND r.created_at < ? ");
            args.add(java.sql.Timestamp.valueOf(to));
        }
        BigDecimal sum = jdbc.queryForObject(sql.toString(), BigDecimal.class, args.toArray());
        return sum == null ? BigDecimal.ZERO : sum;
    }
}
