package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventRevision;
import com.hades.events.services.EventService;
import jakarta.servlet.http.HttpSession;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * Trash / restore / purge (task 15), revisions and rollback (task 08) pages.
 */
@Controller
public class EventLifecycleController {
    private final EventService eventService;
    private final CurrentUser currentUser;

    public EventLifecycleController(EventService eventService, CurrentUser currentUser) {
        this.eventService = eventService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events/{id}/restore")
    public String restore(@PathVariable UUID id, HttpSession session, RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            eventService.restore(user, id);
            redirect.addFlashAttribute("message", "Event restored.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/trash";
    }

    @PostMapping("/events/{id}/purge")
    public String purge(@PathVariable UUID id, HttpSession session, RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            eventService.purge(user, id);
            redirect.addFlashAttribute("message", "Event permanently deleted.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/trash";
    }

    @GetMapping("/trash")
    public String trash(HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        model.addAttribute("events", eventService.trash(user));
        return "trash";
    }

    @GetMapping("/events/{id}/revisions")
    public String revisions(@PathVariable UUID id, HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        List<EventRevision> revisions = eventService.revisions(id);
        model.addAttribute("eventId", id);
        model.addAttribute("revisions", revisions);
        return "revisions";
    }

    @PostMapping("/events/{id}/revisions/{revisionId}/restore")
    public String rollback(
            @PathVariable UUID id,
            @PathVariable UUID revisionId,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            eventService.rollback(user, id, revisionId);
            redirect.addFlashAttribute("message", "Rolled back to the previous revision.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + id + "/revisions";
    }
}
