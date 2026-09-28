package com.hades.events.controllers;

import com.hades.events.models.EventForm;
import com.hades.events.models.UserRole;
import com.hades.events.services.EventService;
import jakarta.servlet.http.HttpSession;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class EventController {
    private final EventService eventService;
    private final CurrentUser currentUser;

    public EventController(EventService eventService, CurrentUser currentUser) {
        this.eventService = eventService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events")
    public String create(
            @ModelAttribute EventForm eventForm,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            var user = currentUser.get(session).orElseThrow(() -> new IllegalStateException("Please log in first."));
            requireEventManager(user.getRole());
            eventForm.setOrganizerId(user.getId());
            eventService.create(eventForm);
            redirectAttributes.addFlashAttribute("message", "Event created.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/";
    }

    @PostMapping("/events/{id}/publish")
    public String publish(
            @PathVariable UUID id,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            requireEventManager(currentUser.get(session)
                    .orElseThrow(() -> new IllegalStateException("Please log in first."))
                    .getRole());
            eventService.publish(id);
            redirectAttributes.addFlashAttribute("message", "Event published.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + id;
    }

    @PostMapping("/events/{id}/cancel")
    public String cancel(
            @PathVariable UUID id,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            requireEventManager(currentUser.get(session)
                    .orElseThrow(() -> new IllegalStateException("Please log in first."))
                    .getRole());
            eventService.cancel(id);
            redirectAttributes.addFlashAttribute("message", "Event cancelled.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + id;
    }

    private void requireEventManager(UserRole role) {
        if (role == UserRole.STUDENT) {
            throw new IllegalStateException("Only organizers can manage events.");
        }
    }
}
