package com.hades.events.controllers;

import com.hades.events.exceptions.BadRequestException;
import com.hades.events.models.AppUser;
import com.hades.events.services.ExportService;
import com.hades.events.services.ImportService;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** CSV/XLSX export (task 06) and imports with preview + report (task 07). */
@Controller
public class DataTransferController {
    private final ExportService exportService;
    private final ImportService importService;
    private final CurrentUser currentUser;

    public DataTransferController(ExportService exportService, ImportService importService, CurrentUser currentUser) {
        this.exportService = exportService;
        this.importService = importService;
        this.currentUser = currentUser;
    }

    @GetMapping("/events/export")
    public ResponseEntity<byte[]> export(
            @RequestParam(defaultValue = "csv") String format,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            HttpSession session) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return ResponseEntity.status(302).header(HttpHeaders.LOCATION, "/login").build();
        }
        ExportService.ExportFilter filter = ExportService.filter(q, category, status, from, to);
        byte[] payload;
        String extension;
        if ("xlsx".equalsIgnoreCase(format)) {
            payload = exportService.xlsx(user, filter);
            extension = "xlsx";
        } else if ("csv".equalsIgnoreCase(format)) {
            payload = exportService.csv(user, filter);
            extension = "csv";
        } else {
            throw new BadRequestException("Unsupported export format: " + format);
        }
        String filename = "events-export." + extension;
        return ResponseEntity.ok()
                .contentType(extension.equals("csv")
                        ? new MediaType("text", "csv", StandardCharsets.UTF_8)
                        : MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(payload);
    }

    @GetMapping("/events/import")
    public String importPage(HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        return "events-import";
    }

    @PostMapping("/events/import")
    public String importFile(
            @RequestParam("file") MultipartFile file,
            @RequestParam(defaultValue = "preview") String mode,
            HttpSession session,
            RedirectAttributes redirect,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            byte[] content = file.getBytes();
            boolean commit = "commit".equalsIgnoreCase(mode);
            ImportService.ImportReport report = commit
                    ? importService.commit(user, file.getOriginalFilename(), content)
                    : importService.preview(user, file.getOriginalFilename(), content);
            model.addAttribute("report", report);
            model.addAttribute("mode", commit ? "commit" : "preview");
            return "events-import";
        } catch (IOException exception) {
            redirect.addFlashAttribute("error", "The file cannot be read.");
            return "redirect:/events/import";
        } catch (RuntimeException exception) {
            model.addAttribute("error", exception.getMessage());
            return "events-import";
        }
    }

    @PostMapping("/events/import/preview")
    public String previewFile(
            @RequestParam("file") MultipartFile file,
            HttpSession session,
            RedirectAttributes redirect,
            Model model) {
        return importFile(file, "preview", session, redirect, model);
    }
}
