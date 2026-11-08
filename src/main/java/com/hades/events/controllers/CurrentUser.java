package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class CurrentUser {
    private static final String SESSION_USER_ID = "currentUserId";

    private final UserService userService;

    public CurrentUser(UserService userService) {
        this.userService = userService;
    }

    public void signIn(HttpSession session, AppUser user) {
        session.setAttribute(SESSION_USER_ID, user.getId());
    }

    public Optional<AppUser> get(HttpSession session) {
        Object value = session.getAttribute(SESSION_USER_ID);
        if (value instanceof UUID userId) {
            AppUser user = userService.get(userId);
            return user.isActive() ? Optional.of(user) : Optional.empty();
        }
        return Optional.empty();
    }
}
