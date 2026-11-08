package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.services.EventService;
import jakarta.servlet.http.HttpSession;

import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.time.LocalDateTime;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.ui.Model;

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

    @GetMapping("/filter")
    public String filterPage(
            @RequestParam(required=false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startRange,
            @RequestParam(required=false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endRange,
            Model model,
            HttpSession session){
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }

        List<SchoolEvent> events;
        if (startRange == null || endRange == null){
            events = eventService.getAll();
        } else {
            events = eventService.filter(startRange, endRange);
        }

        model.addAttribute("events", events);
        return "filter";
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
