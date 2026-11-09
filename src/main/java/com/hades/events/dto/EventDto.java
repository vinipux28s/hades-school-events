package com.hades.events.dto;

import com.hades.events.services.EventService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/** Externally visible event representation; internal entity snapshots are not exposed. */
public record EventDto(
        UUID id,
        UUID organizerId,
        String title,
        String description,
        String category,
        LocalDateTime startsAt,
        LocalDateTime endsAt,
        String location,
        int capacity,
        BigDecimal ticketPrice,
        String status,
        long lockVersion,
        long confirmedCount,
        long attendedCount,
        long waitlistCount) {

    public static EventDto from(EventService.EventView view) {
        var event = view.event();
        return new EventDto(event.getId(), event.getOrganizerId(), event.getTitle(), event.getDescription(),
                event.getCategory(), event.getStartsAt(), event.getEndsAt(), event.getLocation(),
                event.getCapacity(), event.getTicketPrice(), event.getStatus().name(), event.getLockVersion(),
                view.confirmedCount(), view.attendedCount(), view.waitlistCount());
    }
}
