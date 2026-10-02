package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserRole;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class UserController {
    private final CurrentUser currentUser;
    private final UserService userService;

    public UserController(CurrentUser currentUser, UserService userService) {
        this.currentUser = currentUser;
        this.userService = userService;
    }

    @GetMapping("/users")
    public String users(HttpSession session, Model model) {
        AppUser admin = currentUser.get(session).orElse(null);
        if (admin == null) {
            return "redirect:/login";
        }
        if (!userService.isAdmin(admin)) {
            return "redirect:/";
        }
        model.addAttribute("currentUser", admin);
        model.addAttribute("users", userService.managedUsers());
        model.addAttribute("roles", userService.managedRoles());
        return "users";
    }

    @PostMapping("/users")
    public String create(
            @RequestParam String displayName,
            @RequestParam String email,
            @RequestParam(required = false) String phone,
            @RequestParam String password,
            @RequestParam UserRole role,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            userService.createManagedUser(requireAdmin(session), displayName, email, phone, password, role);
            redirectAttributes.addFlashAttribute("message", "Потребителят е създаден.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/users";
    }

    @PostMapping("/users/{id}")
    public String update(
            @PathVariable UUID id,
            @RequestParam String displayName,
            @RequestParam String email,
            @RequestParam(required = false) String phone,
            @RequestParam UserRole role,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            AppUser admin = requireAdmin(session);
            userService.updateProfile(admin, id, displayName, email, phone);
            userService.updateRole(admin, id, role);
            redirectAttributes.addFlashAttribute("message", "Профилът е обновен.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/users";
    }

    @PostMapping("/users/{id}/deactivate")
    public String deactivate(
            @PathVariable UUID id,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            userService.deactivate(requireAdmin(session), id);
            redirectAttributes.addFlashAttribute("message", "Потребителят е деактивиран.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/users";
    }

    private AppUser requireAdmin(HttpSession session) {
        AppUser user = currentUser.get(session)
                .orElseThrow(() -> new IllegalArgumentException("Login is required."));
        if (!userService.isAdmin(user)) {
            throw new IllegalArgumentException("Only administrators can manage users.");
        }
        return user;
    }
}
