package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.UserAnalyticsService;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class UserAnalyticsController {
    private final CurrentUser currentUser;
    private final UserService userService;
    private final UserAnalyticsService userAnalyticsService;

    public UserAnalyticsController(
            CurrentUser currentUser,
            UserAnalyticsService userAnalyticsService,
            UserService userService) {
        this.currentUser = currentUser;
        this.userService = userService;
        this.userAnalyticsService = userAnalyticsService;
    }

    @GetMapping("/user-analytics")
    public String analytics(
            @RequestParam(defaultValue = "today") String period,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        if (!userService.isAdmin(user)) {
            return "redirect:/";
        }
        model.addAttribute("currentUser", user);
        model.addAttribute("dashboard", userAnalyticsService.dashboard(period));
        return "user-analytics";
    }

}
