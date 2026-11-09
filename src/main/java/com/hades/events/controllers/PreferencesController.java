package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserPreferences;
import com.hades.events.services.PreferencesService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** User preferences page persisted between sessions (task 14). */
@Controller
public class PreferencesController {
    private final PreferencesService preferencesService;
    private final CurrentUser currentUser;

    public PreferencesController(PreferencesService preferencesService, CurrentUser currentUser) {
        this.preferencesService = preferencesService;
        this.currentUser = currentUser;
    }

    @GetMapping("/preferences")
    public String preferences(HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        model.addAttribute("preferences", preferencesService.forUser(user));
        return "preferences";
    }

    @PostMapping("/preferences")
    public String update(
            @RequestParam String theme,
            @RequestParam String locale,
            @RequestParam int pageSize,
            @RequestParam String channel,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            preferencesService.update(user, theme, locale, pageSize, channel);
            redirect.addFlashAttribute("message", "Preferences saved.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/preferences";
    }
}
