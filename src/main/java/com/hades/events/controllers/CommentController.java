package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.CommentService;
import jakarta.servlet.http.HttpSession;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Comment flows (task 12): replies, author edits, moderation deletes. */
@Controller
public class CommentController {
    private final CommentService commentService;
    private final CurrentUser currentUser;

    public CommentController(CommentService commentService, CurrentUser currentUser) {
        this.commentService = commentService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events/{eventId}/comments")
    public String add(
            @PathVariable UUID eventId,
            @RequestParam String body,
            @RequestParam(required = false) UUID parentId,
            @RequestParam(defaultValue = "0") int page,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            commentService.add(user, eventId, body, parentId);
            redirect.addFlashAttribute("message", "Comment added.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId + "?commentsPage=" + page;
    }

    @PostMapping("/comments/{commentId}/edit")
    public String edit(
            @PathVariable UUID commentId,
            @RequestParam String body,
            @RequestParam UUID eventId,
            @RequestParam(defaultValue = "0") int page,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            commentService.edit(user, commentId, body);
            redirect.addFlashAttribute("message", "Comment updated.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId + "?commentsPage=" + page;
    }

    @PostMapping("/comments/{commentId}/delete")
    public String delete(
            @PathVariable UUID commentId,
            @RequestParam UUID eventId,
            @RequestParam(defaultValue = "0") int page,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            commentService.delete(user, commentId);
            redirect.addFlashAttribute("message", "Comment deleted.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId + "?commentsPage=" + page;
    }
}
