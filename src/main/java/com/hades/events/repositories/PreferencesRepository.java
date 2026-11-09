package com.hades.events.repositories;

import com.hades.events.models.UserPreferences;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Persisted user preferences (task 14). */
@Repository
public class PreferencesRepository {
    private static final RowMapper<UserPreferences> ROW_MAPPER = (rs, rowNum) -> {
        UserPreferences preferences = new UserPreferences();
        preferences.setUserId(rs.getObject("user_id", UUID.class));
        preferences.setTheme(rs.getString("theme"));
        preferences.setLocale(rs.getString("locale"));
        preferences.setPageSize(rs.getInt("page_size"));
        preferences.setPreferredNotificationChannel(rs.getString("notification_channel"));
        preferences.setUpdatedAt(rs.getTimestamp("updated_at").toInstant());
        return preferences;
    };

    private final JdbcTemplate jdbc;

    public PreferencesRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UserPreferences> findByUserId(UUID userId) {
        return jdbc.query("SELECT * FROM user_preferences WHERE user_id = ?", ROW_MAPPER, userId)
                .stream()
                .findFirst();
    }

    public void save(UserPreferences preferences) {
        int updated = jdbc.update("""
                UPDATE user_preferences
                SET theme = ?, locale = ?, page_size = ?, notification_channel = ?, updated_at = ?
                WHERE user_id = ?
                """,
                preferences.getTheme(),
                preferences.getLocale(),
                preferences.getPageSize(),
                preferences.getPreferredNotificationChannel(),
                Timestamp.from(preferences.getUpdatedAt()),
                preferences.getUserId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO user_preferences (user_id, theme, locale, page_size, notification_channel, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    preferences.getUserId(),
                    preferences.getTheme(),
                    preferences.getLocale(),
                    preferences.getPageSize(),
                    preferences.getPreferredNotificationChannel(),
                    Timestamp.from(preferences.getUpdatedAt()));
        }
    }
}
