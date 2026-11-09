package com.hades.events.dto;

import com.hades.events.models.Attachment;
import java.time.Instant;
import java.util.UUID;

public record AttachmentDto(UUID id, UUID eventId, UUID uploaderId, String originalName,
                            String contentType, long sizeBytes, Instant uploadedAt) {
    public static AttachmentDto from(Attachment attachment) {
        return new AttachmentDto(attachment.getId(), attachment.getEventId(), attachment.getUploaderId(),
                attachment.getOriginalName(), attachment.getContentType(), attachment.getSizeBytes(),
                attachment.getUploadedAt());
    }
}
