package com.hades.events.services;

import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.models.AppUser;
import com.hades.events.models.Attachment;
import com.hades.events.repositories.AttachmentRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/** Upload / download of event attachments with format and size limits (task 05). */
@Service
public class AttachmentService {
    public static final long MAX_BYTES = 2L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS =
            Set.of("pdf", "png", "jpg", "jpeg", "gif", "webp", "txt", "csv", "xlsx", "docx", "zip");

    private final AttachmentRepository attachmentRepository;
    private final AccessPolicy accessPolicy;
    private final Path storageDirectory;

    public AttachmentService(
            AttachmentRepository attachmentRepository,
            AccessPolicy accessPolicy,
            @Value("${app.attachments.dir:./data/attachments}") String storageDirectory) {
        this.attachmentRepository = attachmentRepository;
        this.accessPolicy = accessPolicy;
        this.storageDirectory = Path.of(storageDirectory).toAbsolutePath().normalize();
    }

    @Transactional
    public Attachment upload(AppUser actor, UUID eventId, MultipartFile file) {
        accessPolicy.requireEditableEvent(actor, eventId);
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("A file is required.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new BadRequestException("Files larger than 2 MB are rejected.");
        }
        String originalName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String extension = extensionOf(originalName);
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new BadRequestException(
                    "File type ." + extension + " is not allowed. Allowed: " + ALLOWED_EXTENSIONS);
        }
        String safeOriginal = originalName.replaceAll("[\\\\/\r\n\t]", "_").strip();
        if (safeOriginal.isBlank() || safeOriginal.equals("_")) {
            throw new BadRequestException("A readable file name is required.");
        }
        String storedName = UUID.randomUUID() + "." + extension;
        try {
            Files.createDirectories(storageDirectory);
            Path target = storageDirectory.resolve(storedName).normalize();
            // never let a crafted name escape the storage directory
            if (!target.startsWith(storageDirectory)) {
                throw new BadRequestException("Unsafe file name.");
            }
            file.transferTo(target);
        } catch (IOException exception) {
            throw new IllegalStateException("Attachment storage is unavailable.", exception);
        }
        Attachment attachment = new Attachment();
        attachment.setEventId(eventId);
        attachment.setUploaderId(actor.getId());
        attachment.setOriginalName(safeOriginal);
        attachment.setContentType(file.getContentType() == null ? "application/octet-stream" : file.getContentType());
        attachment.setSizeBytes(file.getSize());
        attachment.setStoredName(storedName);
        attachmentRepository.save(attachment);
        return attachment;
    }

    public List<Attachment> forEvent(UUID eventId, AppUser viewer) {
        accessPolicy.requireViewableEvent(viewer, eventId);
        return attachmentRepository.findByEventId(eventId);
    }

    /** Reads the bytes for a viewer of the event; anonymous access is rejected upstream. */
    public StoredFile openForDownload(AppUser viewer, UUID eventId, UUID attachmentId) {
        if (viewer == null) {
            throw new com.hades.events.exceptions.AccessDeniedAppException("Login is required to download files.");
        }
        accessPolicy.requireViewableEvent(viewer, eventId);
        Attachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new NotFoundException("Attachment not found."));
        if (!attachment.getEventId().equals(eventId)) {
            throw new NotFoundException("Attachment not found.");
        }
        Path target = storageDirectory.resolve(attachment.getStoredName()).normalize();
        if (!target.startsWith(storageDirectory) || !Files.exists(target)) {
            throw new NotFoundException("Attachment file is missing.");
        }
        try {
            return new StoredFile(attachment, Files.readAllBytes(target));
        } catch (IOException exception) {
            throw new IllegalStateException("Attachment cannot be read.", exception);
        }
    }

    @Transactional
    public void delete(AppUser actor, UUID eventId, UUID attachmentId) {
        Attachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new NotFoundException("Attachment not found."));
        if (!attachment.getEventId().equals(eventId)) {
            throw new NotFoundException("Attachment not found.");
        }
        boolean uploader = attachment.getUploaderId().equals(actor.getId());
        boolean admin = accessPolicy.canManageUsers(actor);
        if (!uploader && !admin) {
            throw new com.hades.events.exceptions.AccessDeniedAppException(
                    "Only the uploader or an administrator can delete an attachment.");
        }
        attachmentRepository.delete(attachmentId);
        try {
            Path target = storageDirectory.resolve(attachment.getStoredName()).normalize();
            if (target.startsWith(storageDirectory)) {
                Files.deleteIfExists(target);
            }
        } catch (IOException ignored) {
            // metadata is gone; a leftover file is harmless
        }
    }

    private String extensionOf(String originalName) {
        int dot = originalName == null ? -1 : originalName.lastIndexOf('.');
        if (dot < 0 || dot == originalName.length() - 1) {
            return "";
        }
        return originalName.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    public record StoredFile(Attachment attachment, byte[] content) {
    }
}
