package com.hades.events.services;

import com.hades.events.exceptions.BadRequestException;
import com.hades.events.models.AppUser;
import com.hades.events.models.UserPreferences;
import com.hades.events.repositories.PreferencesRepository;
import java.time.Instant;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Persisted user preferences (task 14); applied to listings and theming. */
@Service
public class PreferencesService {
    private static final Set<String> THEMES = Set.of("light", "dark");
    private static final Set<String> LOCALES = Set.of("en", "bg");
    private static final Set<String> CHANNELS = Set.of("IN_APP", "EMAIL", "NONE");

    private final PreferencesRepository preferencesRepository;

    public PreferencesService(PreferencesRepository preferencesRepository) {
        this.preferencesRepository = preferencesRepository;
    }

    public UserPreferences forUser(AppUser user) {
        if (user == null) {
            return UserPreferences.defaults(UUID_EMPTY);
        }
        return preferencesRepository.findByUserId(user.getId()).orElseGet(() -> UserPreferences.defaults(user.getId()));
    }

    private static final java.util.UUID UUID_EMPTY = new java.util.UUID(0L, 0L);

    @Transactional
    public UserPreferences update(AppUser user, String theme, String locale, Integer pageSize, String channel) {
        UserPreferences preferences = preferencesRepository.findByUserId(user.getId())
                .orElseGet(() -> UserPreferences.defaults(user.getId()));
        if (theme != null && !theme.isBlank()) {
            String normalized = theme.strip().toLowerCase();
            if (!THEMES.contains(normalized)) {
                throw new BadRequestException("Unsupported theme. Allowed: " + THEMES + ".");
            }
            preferences.setTheme(normalized);
        }
        if (locale != null && !locale.isBlank()) {
            String normalized = locale.strip().toLowerCase();
            if (!LOCALES.contains(normalized)) {
                throw new BadRequestException("Unsupported locale. Allowed: " + LOCALES + ".");
            }
            preferences.setLocale(normalized);
        }
        if (pageSize != null) {
            if (pageSize < UserPreferences.MIN_PAGE_SIZE || pageSize > UserPreferences.MAX_PAGE_SIZE) {
                throw new BadRequestException("Page size must be between "
                        + UserPreferences.MIN_PAGE_SIZE + " and " + UserPreferences.MAX_PAGE_SIZE + ".");
            }
            preferences.setPageSize(pageSize);
        }
        if (channel != null && !channel.isBlank()) {
            String normalized = channel.strip().toUpperCase();
            if (!CHANNELS.contains(normalized)) {
                throw new BadRequestException("Unsupported notification channel. Allowed: " + CHANNELS + ".");
            }
            preferences.setPreferredNotificationChannel(normalized);
        }
        preferences.setUpdatedAt(Instant.now());
        preferencesRepository.save(preferences);
        return preferences;
    }
}
