package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.EventStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.services.EventService;
import com.hades.events.services.EventSearchService;
import com.hades.events.services.PreferencesService;
import jakarta.servlet.http.HttpSession;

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

/**
 * MVC event flows. Every mutation is re-authorized server-side (task 01) and routed
 * through the workflow state machine (task 09) and revision/audit services.
 */
@Controller
public class EventController {
    private final EventService eventService;
    private final CurrentUser currentUser;
    private final EventSearchService searchService;
    private final PreferencesService preferencesService;

    public EventController(EventService eventService, CurrentUser currentUser,
                           EventSearchService searchService,
                           PreferencesService preferencesService) {
        this.eventService = eventService;
        this.currentUser = currentUser;
        this.searchService = searchService;
        this.preferencesService = preferencesService;
    }

    @PostMapping("/events")
    public String create(
            @ModelAttribute EventForm eventForm,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            redirectAttributes.addFlashAttribute("error", "Please log in first.");
            return "redirect:/login";
        }
        try {
            eventService.create(eventForm, user);
            redirectAttributes.addFlashAttribute("message", "Event created.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/";
    }

    @PostMapping("/events/{id}/edit")
    public String edit(
            @PathVariable UUID id,
            @ModelAttribute EventForm eventForm,
            @RequestParam(required = false) Long expectedLockVersion,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            redirectAttributes.addFlashAttribute("error", "Please log in first.");
            return "redirect:/login";
        }
        try {
            eventService.update(user, id, eventForm, expectedLockVersion);
            redirectAttributes.addFlashAttribute("message", "Event updated.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + id;
    }

    @PostMapping("/events/{id}/transition")
    public String transition(
            @PathVariable UUID id,
            @RequestParam String target,
            @RequestParam(required = false) Long expectedLockVersion,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            redirectAttributes.addFlashAttribute("error", "Please log in first.");
            return "redirect:/login";
        }
        try {
            EventStatus targetStatus = UserStatusResolver.resolve(target);
            eventService.transition(user, id, targetStatus, expectedLockVersion);
            redirectAttributes.addFlashAttribute("message", "Status changed to " + targetStatus + ".");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + id;
    }

    @PostMapping("/events/{id}/delete")
    public String softDelete(
            @PathVariable UUID id,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            eventService.softDelete(user, id);
            redirectAttributes.addFlashAttribute("message", "Event moved to trash.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/";
    }

    @GetMapping("/events/search")
    public String searchPage(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String dir,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        int defaultSize = preferencesService.forUser(user).getPageSize();
        var result = searchService.search(user, q, category, status, null, from, to, sort, dir, page, size,
                defaultSize);
        model.addAttribute("result", result);
        model.addAttribute("q", q == null ? "" : q);
        model.addAttribute("category", category == null ? "" : category);
        model.addAttribute("status", status == null ? "" : status);
        model.addAttribute("from", from);
        model.addAttribute("to", to);
        model.addAttribute("sort", sort == null ? "starts_at" : sort);
        model.addAttribute("dir", dir == null ? "asc" : dir);
        return "events-search";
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

    private static final class UserStatusResolver {
        private static EventStatus resolve(String target) {
            try {
                return EventStatus.valueOf(target.strip().toUpperCase());
            } catch (RuntimeException failure) {
                throw new IllegalArgumentException("Unknown workflow target: " + target);
            }
        }
    }
}
