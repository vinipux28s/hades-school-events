package com.hades.events.services;

import com.hades.events.models.EventStatus;
import com.hades.events.models.SchoolEvent;
import java.math.BigDecimal;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/**
 * Flat, human-readable snapshot encoding used by the revision store (task 08).
 * Every value is URL-encoded so pipe separates are unambiguous.
 */
final class EventSnapshots {
    private static final String SEP = "|";
    private static final DateTimeFormatter TS = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    private EventSnapshots() {
    }

    static String encode(SchoolEvent event) {
        return String.join(SEP,
                enc(event.getTitle()),
                enc(event.getDescription()),
                enc(event.getCategory()),
                enc(event.getLocation()),
                event.getStartsAt() == null ? "" : event.getStartsAt().format(TS),
                event.getEndsAt() == null ? "" : event.getEndsAt().format(TS),
                String.valueOf(event.getCapacity()),
                event.getTicketPrice() == null ? "0" : event.getTicketPrice().toPlainString(),
                event.getStatus().name(),
                String.valueOf(event.getLockVersion()));
    }

    static void apply(SchoolEvent event, String snapshot) {
        String[] parts = snapshot.split("\\|", -1);
        event.setTitle(dec(value(parts, 0)));
        event.setDescription(dec(value(parts, 1)));
        event.setCategory(dec(value(parts, 2)));
        event.setLocation(dec(value(parts, 3)));
        String starts = value(parts, 4);
        String ends = value(parts, 5);
        if (!starts.isBlank()) {
            event.setStartsAt(LocalDateTime.parse(starts, TS));
        }
        if (!ends.isBlank()) {
            event.setEndsAt(LocalDateTime.parse(ends, TS));
        }
        event.setCapacity(Math.max(1, Integer.parseInt(value(parts, 6).isBlank() ? "1" : value(parts, 6))));
        event.setTicketPrice(new BigDecimal(value(parts, 7).isBlank() ? "0" : value(parts, 7)));
        event.setStatus(EventStatus.valueOf(value(parts, 8).isBlank() ? "DRAFT" : value(parts, 8)));
    }

    static String diff(SchoolEvent before, SchoolEvent after) {
        StringBuilder diff = new StringBuilder();
        diffIfChanged(diff, "title", before.getTitle(), after.getTitle());
        diffIfChanged(diff, "description", before.getDescription(), after.getDescription());
        diffIfChanged(diff, "category", before.getCategory(), after.getCategory());
        diffIfChanged(diff, "location", before.getLocation(), after.getLocation());
        diffIfChanged(diff, "startsAt", String.valueOf(before.getStartsAt()), String.valueOf(after.getStartsAt()));
        diffIfChanged(diff, "endsAt", String.valueOf(before.getEndsAt()), String.valueOf(after.getEndsAt()));
        diffIfChanged(diff, "capacity", String.valueOf(before.getCapacity()), String.valueOf(after.getCapacity()));
        diffIfChanged(diff, "ticketPrice",
                before.getTicketPrice() == null ? "0" : before.getTicketPrice().toPlainString(),
                after.getTicketPrice() == null ? "0" : after.getTicketPrice().toPlainString());
        diffIfChanged(diff, "status", before.getStatus().name(), after.getStatus().name());
        return diff.isEmpty() ? "no field changed" : diff.toString();
    }

    static String created(SchoolEvent event) {
        return String.join("; ",
                createdValue("title", event.getTitle()),
                createdValue("description", event.getDescription()),
                createdValue("category", event.getCategory()),
                createdValue("location", event.getLocation()),
                createdValue("startsAt", String.valueOf(event.getStartsAt())),
                createdValue("endsAt", String.valueOf(event.getEndsAt())),
                createdValue("capacity", String.valueOf(event.getCapacity())),
                createdValue("ticketPrice", event.getTicketPrice().toPlainString()),
                createdValue("status", event.getStatus().name()));
    }

    static boolean same(SchoolEvent before, SchoolEvent after) {
        return "no field changed".equals(diff(before, after));
    }

    private static void diffIfChanged(StringBuilder out, String field, String before, String after) {
        if (!before.equals(after)) {
            out.append(field).append(": '").append(before).append("' -> '").append(after).append("'; ");
        }
    }

    private static String createdValue(String field, String value) {
        return field + ": (none) -> '" + value + "'";
    }

    private static String value(String[] parts, int index) {
        return index < parts.length ? parts[index] : "";
    }

    private static String enc(String raw) {
        return URLEncoder.encode(raw == null ? "" : raw, StandardCharsets.UTF_8);
    }

    private static String dec(String raw) {
        return raw == null || raw.isBlank()
                ? ""
                : URLDecoder.decode(raw, StandardCharsets.UTF_8);
    }
}
