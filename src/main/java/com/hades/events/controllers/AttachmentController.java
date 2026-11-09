package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.Attachment;
import com.hades.events.services.AttachmentService;
import jakarta.servlet.http.HttpSession;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Upload and download of event attachments (task 05). */
@Controller
public class AttachmentController {
    private final AttachmentService attachmentService;
    private final CurrentUser currentUser;

    public AttachmentController(AttachmentService attachmentService, CurrentUser currentUser) {
        this.attachmentService = attachmentService;
        this.currentUser = currentUser;
    }

    @PostMapping("/events/{eventId}/attachments")
    public String upload(
            @PathVariable UUID eventId,
            @RequestParam("file") MultipartFile file,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            Attachment attachment = attachmentService.upload(user, eventId, file);
            redirect.addFlashAttribute("message", "Attachment uploaded: " + attachment.getOriginalName());
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }

    @PostMapping("/events/{eventId}/attachments/{attachmentId}/delete")
    public String delete(
            @PathVariable UUID eventId,
            @PathVariable UUID attachmentId,
            HttpSession session,
            RedirectAttributes redirect) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        try {
            attachmentService.delete(user, eventId, attachmentId);
            redirect.addFlashAttribute("message", "Attachment deleted.");
        } catch (RuntimeException exception) {
            redirect.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/events/" + eventId;
    }

    @ResponseBody
    @GetMapping("/events/{eventId}/attachments")
    public List<Attachment> list(@PathVariable UUID eventId, HttpSession session) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            throw new com.hades.events.exceptions.AccessDeniedAppException("Login is required.");
        }
        return attachmentService.forEvent(eventId, user);
    }

    @GetMapping("/events/{eventId}/attachments/{attachmentId}/download")
    public ResponseEntity<byte[]> download(
            @PathVariable UUID eventId,
            @PathVariable UUID attachmentId,
            HttpSession session) {
        AppUser user = currentUser.get(session).orElse(null);
        var stored = attachmentService.openForDownload(user, eventId, attachmentId);
        String name = stored.attachment().getOriginalName();
        String encoded = URLEncoder.encode(name, StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + name + "\"; filename*=UTF-8''" + encoded)
                .body(stored.content());
    }
}
