package com.hades.events.dto;

import com.hades.events.models.Registration;
import java.time.Instant;
import java.util.UUID;

public record RegistrationDto(UUID id, UUID userId, UUID eventId, String status, Instant createdAt,
                              Instant confirmedAt, Instant cancelledAt) {
    public static RegistrationDto from(Registration registration) {
        return new RegistrationDto(registration.getId(), registration.getUserId(), registration.getEventId(),
                registration.getStatus().name(), registration.getCreatedAt(), registration.getConfirmedAt(),
                registration.getCancelledAt());
    }
}
