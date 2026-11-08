package com.hades.events.controllers;

import com.hades.events.services.RegistrationService;
import jakarta.servlet.http.HttpSession;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class RegistrationController {
    private final RegistrationService registrationService;
    private final CurrentUser currentUser;

    public RegistrationController(RegistrationService registrationService, CurrentUser currentUser) {
        this.registrationService = registrationService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events/{eventId}/registrations")
    public String register(
            @PathVariable UUID eventId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            UUID userId = currentUser.get(session)
                    .orElseThrow(() -> new IllegalStateException("Please log in first."))
                    .getId();
            var registration = registrationService.register(eventId, userId);
            redirectAttributes.addFlashAttribute("message", "Registration " + registration.getStatus().name().toLowerCase() + ".");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }

    @PostMapping("/registrations/{registrationId}/cancel")
    public String cancel(
            @PathVariable UUID registrationId,
            @RequestParam UUID eventId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            UUID userId = currentUser.get(session)
                    .orElseThrow(() -> new IllegalStateException("Please log in first."))
                    .getId();
            registrationService.cancel(registrationId, userId);
            redirectAttributes.addFlashAttribute("message", "Registration cancelled.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }
}
