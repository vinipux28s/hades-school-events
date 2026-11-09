package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.services.AuditService;
import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Audit history viewer restricted to administrators (task 02). */
@Controller
public class AuditController {
    private final AuditService auditService;
    private final CurrentUser currentUser;

    public AuditController(AuditService auditService, CurrentUser currentUser) {
        this.auditService = auditService;
        this.currentUser = currentUser;
    }

    @GetMapping("/audit")
    public String auditPage(
            @RequestParam(required = false) UUID actorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) String entityType,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        Instant fromAt = from == null ? null : from.toInstant(ZoneOffset.UTC);
        Instant toAt = to == null ? null : to.toInstant(ZoneOffset.UTC);
        boolean admin = user.getRole().name().equals("ADMIN") || user.getRole().name().equals("SUPER_ADMIN");
        model.addAttribute("entries", admin
                ? auditService.forAdmin(actorId, fromAt, toAt, entityType, user)
                : List.of());
        model.addAttribute("allowed", admin);
        model.addAttribute("actorId", actorId);
        model.addAttribute("entityType", entityType == null ? "" : entityType);
        model.addAttribute("from", from);
        model.addAttribute("to", to);
        return "audit";
    }
}
