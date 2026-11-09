package com.hades.events.models;

import java.time.Instant;
import java.util.UUID;

/** Metadata kept in DB for an uploaded file; the bytes live on disk (task 05). */
public class Attachment {
    private UUID id = UUID.randomUUID();
    private UUID eventId;
    private UUID uploaderId;
    private String originalName = "";
    private String contentType = "";
    private long sizeBytes;
    private String storedName = "";
    private Instant uploadedAt = Instant.now();

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getEventId() {
        return eventId;
    }

    public void setEventId(UUID eventId) {
        this.eventId = eventId;
    }

    public UUID getUploaderId() {
        return uploaderId;
    }

    public void setUploaderId(UUID uploaderId) {
        this.uploaderId = uploaderId;
    }

    public String getOriginalName() {
        return originalName;
    }

    public void setOriginalName(String originalName) {
        String safe = originalName == null ? "" : originalName.replaceAll("[\\\\/\r\n\t]", "_").trim();
        this.originalName = safe;
    }

    public String getContentType() {
        return contentType;
    }

    public void setContentType(String contentType) {
        this.contentType = contentType == null ? "" : contentType;
    }

    public long getSizeBytes() {
        return sizeBytes;
    }

    public void setSizeBytes(long sizeBytes) {
        this.sizeBytes = sizeBytes;
    }

    public String getStoredName() {
        return storedName;
    }

    public void setStoredName(String storedName) {
        this.storedName = storedName == null ? "" : storedName;
    }

    public Instant getUploadedAt() {
        return uploadedAt;
    }

    public void setUploadedAt(Instant uploadedAt) {
        this.uploadedAt = uploadedAt;
    }
}
