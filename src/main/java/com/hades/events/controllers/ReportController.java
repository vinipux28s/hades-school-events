package com.hades.events.controllers;

import com.hades.events.services.ReportService;
import com.hades.events.services.PdfReportService;
import jakarta.servlet.http.HttpSession;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class ReportController {
    private final CurrentUser currentUser;
    private final PdfReportService pdfReportService;
    private final ReportService reportService;

    public ReportController(CurrentUser currentUser, PdfReportService pdfReportService, ReportService reportService) {
        this.currentUser = currentUser;
        this.pdfReportService = pdfReportService;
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

    @GetMapping("/reports.pdf")
    public ResponseEntity<byte[]> reportPdf(
            @RequestParam(required = false) String month,
            @RequestParam(defaultValue = "1") int months,
            HttpSession session) {
        if (currentUser.get(session).isEmpty()) {
            return ResponseEntity.status(302)
                    .header(HttpHeaders.LOCATION, "/login")
                    .build();
        }

        var report = reportService.build(month, months);
        byte[] pdf = pdfReportService.render(report);
        String filename = "report-" + report.selectedMonth() + ".pdf";
        String encodedFilename = URLEncoder.encode(filename, StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"; filename*=UTF-8''" + encodedFilename)
                .body(pdf);
    }
}


