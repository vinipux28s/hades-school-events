package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.OnlineMeetingService;
import jakarta.servlet.http.HttpSession;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class OnlineMeetingController {
    private final CurrentUser currentUser;
    private final OnlineMeetingService meetingService;

    public OnlineMeetingController(CurrentUser currentUser, OnlineMeetingService meetingService) {
        this.currentUser = currentUser;
        this.meetingService = meetingService;
    }

    @PostMapping("/events/{eventId}/online-meeting")
    public String create(
            @PathVariable UUID eventId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }

        try {
            meetingService.create(user, eventId);
            redirectAttributes.addFlashAttribute("message", "Online meeting created.");
        } catch (IllegalArgumentException | IllegalStateException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }
}
