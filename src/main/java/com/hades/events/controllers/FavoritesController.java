package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.FavoritesService;
import jakarta.servlet.http.HttpSession;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Favorites and personal collections (task 13). */
@Controller
public class FavoritesController {
    private final FavoritesService favoritesService;
    private final CurrentUser currentUser;

    public FavoritesController(FavoritesService favoritesService, CurrentUser currentUser) {
        this.favoritesService = favoritesService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events/{eventId}/favorite")
    public String toggleFavorite(
            @PathVariable UUID eventId,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            boolean added = favoritesService.toggleFavorite(user, eventId);
            redirect.addFlashAttribute("message", added ? "Added to favorites." : "Removed from favorites.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }

    @GetMapping("/favorites")
    public String favorites(HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        model.addAttribute("events", favoritesService.favoritesOf(user));
        model.addAttribute("collections", favoritesService.collectionsOf(user));
        return "favorites";
    }

    @PostMapping("/collections")
    public String createCollection(
            @RequestParam String name,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            favoritesService.createCollection(user, name);
            redirect.addFlashAttribute("message", "Collection created.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/favorites";
    }

    @PostMapping("/collections/{collectionId}/items")
    public String addItem(
            @PathVariable UUID collectionId,
            @RequestParam UUID eventId,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            favoritesService.addToCollection(user, collectionId, eventId);
            redirect.addFlashAttribute("message", "Event added to collection.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/collections/" + collectionId;
    }

    @PostMapping("/collections/{collectionId}/items/{eventId}/remove")
    public String removeItem(
            @PathVariable UUID collectionId,
            @PathVariable UUID eventId,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            favoritesService.removeFromCollection(user, collectionId, eventId);
            redirect.addFlashAttribute("message", "Event removed from collection.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/collections/" + collectionId;
    }

    @GetMapping("/collections/{collectionId}")
    public String collection(
            @PathVariable UUID collectionId,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            model.addAttribute("cid", collectionId);
            model.addAttribute("collectionName", favoritesService.collectionName(user, collectionId));
            model.addAttribute("events", favoritesService.collectionEvents(user, collectionId));
        } catch (RuntimeException exception) {
            model.addAttribute("error", exception.getMessage());
            model.addAttribute("collectionName", "");
            model.addAttribute("events", List.of());
        }
        return "collection";
    }
}
