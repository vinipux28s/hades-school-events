package com.hades.events.dto;

import com.hades.events.models.EventForm;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;

/** Validated request body for creating/updating events over the REST API (task 16). */
public record EventRequest(
        UUID organizerId,
        @NotBlank(message = "Title is required.") @Size(max = 120, message = "Title must be at most 120 characters.")
        String title,
        @Size(max = 2000, message = "Description must be at most 2000 characters.") String description,
        String category,
        @NotNull(message = "Start date is required.") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        LocalDateTime startsAt,
        @NotNull(message = "End date is required.") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        LocalDateTime endsAt,
        String location,
        @NotNull(message = "Capacity is required.") Integer capacity,
        @NotNull(message = "Ticket price is required.") @PositiveOrZero(message = "Ticket price must not be negative.")
        BigDecimal ticketPrice,
        boolean publish) {

    public EventForm toForm() {
        EventForm form = new EventForm();
        form.setOrganizerId(organizerId);
        form.setTitle(title);
        form.setDescription(description == null ? "" : description);
        form.setCategory(category == null || category.isBlank() ? "General" : category);
        form.setStartsAt(startsAt);
        form.setEndsAt(endsAt);
        form.setLocation(location == null ? "" : location);
        form.setCapacity(capacity == null ? 1 : capacity);
        form.setTicketPrice(ticketPrice == null ? BigDecimal.ZERO : ticketPrice);
        form.setPublished(publish);
        return form;
    }
}
