package com.hades.events.dto;

import com.hades.events.models.NotificationMessage;
import java.time.Instant;
import java.util.UUID;

public record NotificationDto(UUID id, UUID userId, UUID eventId, String type, String title, String body,
                              Instant createdAt, boolean read) {
    public static NotificationDto from(NotificationMessage message) {
        return new NotificationDto(message.getId(), message.getUserId(), message.getEventId(),
                message.getType().name(), message.getTitle(), message.getBody(), message.getCreatedAt(),
                message.isRead());
    }
}
