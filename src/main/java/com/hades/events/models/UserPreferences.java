package com.hades.events.models;

import java.time.Instant;
import java.util.UUID;

/** Per-user preferences persisted between sessions (task 14). */
public class UserPreferences {
    public static final int MIN_PAGE_SIZE = 1;
    public static final int MAX_PAGE_SIZE = 100;

    private UUID userId;
    private String theme = "light";
    private String locale = "en";
    private int pageSize = 10;
    private String preferredNotificationChannel = "IN_APP";
    private Instant updatedAt = Instant.now();

    public static UserPreferences defaults(UUID userId) {
        UserPreferences preferences = new UserPreferences();
        preferences.setUserId(userId);
        return preferences;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getTheme() {
        return theme == null || theme.isBlank() ? "light" : theme;
    }

    public void setTheme(String theme) {
        this.theme = theme;
    }

    public String getLocale() {
        return locale == null || locale.isBlank() ? "en" : locale;
    }

    public void setLocale(String locale) {
        this.locale = locale;
    }

    public int getPageSize() {
        return Math.min(Math.max(pageSize, MIN_PAGE_SIZE), MAX_PAGE_SIZE);
    }

    public void setPageSize(int pageSize) {
        this.pageSize = pageSize;
    }

    public String getPreferredNotificationChannel() {
        return preferredNotificationChannel == null || preferredNotificationChannel.isBlank()
                ? "IN_APP"
                : preferredNotificationChannel;
    }

    public void setPreferredNotificationChannel(String preferredNotificationChannel) {
        this.preferredNotificationChannel = preferredNotificationChannel;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
