package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserRole;
import com.hades.events.services.UserService.UserPage;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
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
    public String users(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String role,
            @RequestParam(defaultValue = "name") String sort,
            @RequestParam(defaultValue = "asc") String dir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "5") int size,
            HttpSession session,
            Model model) {
        AppUser admin = currentUser.get(session).orElse(null);
        if (admin == null) {
            return "redirect:/login";
        }
        if (!userService.isAdmin(admin)) {
            return "redirect:/";
        }
        UserRole selectedRole = parseRole(role);
        UserPage userPage = userService.searchManagedUsers(q, selectedRole, sort, dir, page, size);
        model.addAttribute("currentUser", admin);
        model.addAttribute("users", userPage.users());
        model.addAttribute("userPage", userPage);
        model.addAttribute("roles", userService.managedRoles());
        model.addAttribute("searchRoles", userService.searchableRoles());
        model.addAttribute("q", q == null ? "" : q);
        model.addAttribute("selectedRole", selectedRole);
        model.addAttribute("sort", sort);
        model.addAttribute("dir", dir);
        model.addAttribute("size", userPage.size());
        model.addAttribute("queryString", queryString(q, selectedRole, sort, dir, userPage.page(), userPage.size()));
        return "users";
    }

    @PostMapping("/users")
    public String create(
            @RequestParam String displayName,
            @RequestParam String email,
            @RequestParam(required = false) String phone,
            @RequestParam String password,
            @RequestParam UserRole role,
            @RequestParam(required = false) String returnTo,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            userService.createManagedUser(requireAdmin(session), displayName, email, phone, password, role);
            redirectAttributes.addFlashAttribute("message", "Потребителят е създаден.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return redirectToUsers(returnTo);
    }

    @PostMapping("/users/{id}")
    public String update(
            @PathVariable UUID id,
            @RequestParam String displayName,
            @RequestParam String email,
            @RequestParam(required = false) String phone,
            @RequestParam UserRole role,
            @RequestParam(required = false) String returnTo,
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
        return redirectToUsers(returnTo);
    }

    @PostMapping("/users/{id}/deactivate")
    public String deactivate(
            @PathVariable UUID id,
            @RequestParam(required = false) String returnTo,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            userService.deactivate(requireAdmin(session), id);
            redirectAttributes.addFlashAttribute("message", "Потребителят е деактивиран.");
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return redirectToUsers(returnTo);
    }

    private AppUser requireAdmin(HttpSession session) {
        AppUser user = currentUser.get(session)
                .orElseThrow(() -> new IllegalArgumentException("Login is required."));
        if (!userService.isAdmin(user)) {
            throw new IllegalArgumentException("Only administrators can manage users.");
        }
        return user;
    }

    private String redirectToUsers(String returnTo) {
        if (returnTo == null || returnTo.isBlank()) {
            return "redirect:/users";
        }
        return "redirect:/users?" + returnTo;
    }

    private UserRole parseRole(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        return UserRole.valueOf(role);
    }

    private String queryString(String q, UserRole role, String sort, String dir, int page, int size) {
        return "q=" + encode(q == null ? "" : q)
                + "&role=" + encode(role == null ? "" : role.name())
                + "&sort=" + encode(sort)
                + "&dir=" + encode(dir)
                + "&page=" + page
                + "&size=" + size;
    }

    private String encode(String value) {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
