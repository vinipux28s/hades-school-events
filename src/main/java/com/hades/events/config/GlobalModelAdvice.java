package com.hades.events.config;

import com.hades.events.models.AppUser;
import com.hades.events.services.PreferencesService;
import com.hades.events.controllers.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.http.HttpStatus;

/**
 * Shared page model: theme and page size flow from persisted user preferences (task 14);
 * dedicated 403 page for users without access rights (task 01).
 */
@ControllerAdvice
public class GlobalModelAdvice {
    private final CurrentUser currentUser;
    private final PreferencesService preferencesService;

    public GlobalModelAdvice(CurrentUser currentUser, PreferencesService preferencesService) {
        this.currentUser = currentUser;
        this.preferencesService = preferencesService;
    }

    @ModelAttribute("prefTheme")
    public String theme(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        AppUser user = session == null ? null : currentUser.get(session).orElse(null);
        return preferencesService.forUser(user).getTheme();
    }

    @ModelAttribute("prefPageSize")
    public int pageSize(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        AppUser user = session == null ? null : currentUser.get(session).orElse(null);
        return preferencesService.forUser(user).getPageSize();
    }

    @ModelAttribute("prefLocale")
    public String locale(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        AppUser user = session == null ? null : currentUser.get(session).orElse(null);
        return preferencesService.forUser(user).getLocale();
    }
}
