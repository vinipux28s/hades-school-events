package com.hades.events.controllers;

import com.hades.events.services.ReportService;
import jakarta.servlet.http.HttpSession;
import java.time.YearMonth;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class ReportController {
    private final CurrentUser currentUser;
    private final ReportService reportService;

    public ReportController(CurrentUser currentUser, ReportService reportService) {
        this.currentUser = currentUser;
        this.reportService = reportService;
    }

    @GetMapping("/reports")
    public String reports(
            @RequestParam(required = false) String month,
            @RequestParam(defaultValue = "1") int months,
            HttpSession session,
            Model model) {
        if (currentUser.get(session).isEmpty()) {
            return "redirect:/login";
        }

        var report = reportService.build(month, months);
        YearMonth currentMonth = YearMonth.now();
        model.addAttribute("report", report);
        model.addAttribute("monthValue", report.selectedMonth().toString());
        model.addAttribute("minMonth", currentMonth.minusMonths(11).toString());
        model.addAttribute("maxMonth", currentMonth.toString());
        return "reports";
    }
}
