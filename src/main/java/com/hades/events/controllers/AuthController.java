package com.hades.events.controllers;

import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class AuthController {
    private final UserService userService;
    private final CurrentUser currentUser;

    public AuthController(UserService userService, CurrentUser currentUser) {
        this.userService = userService;
        this.currentUser = currentUser;
    }

    @GetMapping("/login")
    public String login(HttpSession session) {
        return currentUser.get(session).isPresent() ? "redirect:/" : "login";
    }

    @PostMapping("/login")
    public String login(
            @RequestParam String email,
            @RequestParam String password,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            currentUser.signIn(session, userService.authenticate(email, password));
            return "redirect:/";
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
            redirectAttributes.addFlashAttribute("email", email);
            return "redirect:/login";
        }
    }

    @GetMapping("/register")
    public String register(Model model, HttpSession session) {
        if (currentUser.get(session).isPresent()) {
            return "redirect:/";
        }
        model.addAttribute("displayName", model.getAttribute("displayName"));
        model.addAttribute("email", model.getAttribute("email"));
        return "register";
    }

    @PostMapping("/register")
    public String register(
            @RequestParam String displayName,
            @RequestParam String email,
            @RequestParam String password,
            @RequestParam String confirmPassword,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        try {
            if (!password.equals(confirmPassword)) {
                throw new IllegalArgumentException("Passwords do not match.");
            }
            currentUser.signIn(session, userService.registerStudent(displayName, email, password));
            return "redirect:/";
        } catch (RuntimeException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
            redirectAttributes.addFlashAttribute("displayName", displayName);
            redirectAttributes.addFlashAttribute("email", email);
            return "redirect:/register";
        }
    }

    @PostMapping("/logout")
    public String logout(HttpSession session) {
        session.invalidate();
        return "redirect:/login";
    }


    @GetMapping("/order")
    public String order(Model model, HttpSession session) {
        if (currentUser.get(session).isEmpty()) {
            return "redirect:/login";
        }
        model.addAttribute("users", userService.orderUsers());
        return "order";
    }
}
