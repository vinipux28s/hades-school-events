package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.StatisticsService;
import jakarta.servlet.http.HttpSession;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Statistics dashboard page with a period filter (task 11). */
@Controller
public class StatisticsController {
    private final StatisticsService statisticsService;
    private final CurrentUser currentUser;

    public StatisticsController(StatisticsService statisticsService, CurrentUser currentUser) {
        this.statisticsService = statisticsService;
        this.currentUser = currentUser;
    }

    @GetMapping("/stats")
    public String stats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        LocalDateTime fromAt = from == null ? null : from.atStartOfDay();
        LocalDateTime toAt = to == null ? null : to.plusDays(1).atStartOfDay();
        var dashboard = statisticsService.dashboard(fromAt, toAt);
        model.addAttribute("stats", dashboard);
        model.addAttribute("from", from);
        model.addAttribute("to", to);
        return "stats";
    }
}
