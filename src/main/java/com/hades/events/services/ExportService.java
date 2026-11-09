package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.SchoolEvent;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * CSV/XLSX export of filtered event rows honoring the caller's rights (task 06).
 * CSV is UTF-8 with a BOM so spreadsheet applications detect the encoding.
 */
@Service
public class ExportService {
    private final EventSearchService searchService;

    public ExportService(EventSearchService searchService) {
        this.searchService = searchService;
    }

    public byte[] csv(AppUser viewer, ExportFilter filter) {
        List<SchoolEvent> events = searchService.allMatching(viewer,
                filter.query(), filter.category(), filter.status(), filter.from(), filter.to());
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try {
            bytes.write(new byte[] {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF}); // UTF-8 BOM
            Writer writer = new OutputStreamWriter(bytes, StandardCharsets.UTF_8);
            writer.write("Title;Category;Status;Location;StartsAt;EndsAt;Capacity;TicketPrice;OrganizerId\r\n");
            for (SchoolEvent event : events) {
                writer.write(String.join(";",
                        csv(event.getTitle()),
                        csv(event.getCategory()),
                        event.getStatus().name(),
                        csv(event.getLocation()),
                        event.getStartsAt() == null ? "" : XlsxWriter.iso(event.getStartsAt()),
                        event.getEndsAt() == null ? "" : XlsxWriter.iso(event.getEndsAt()),
                        String.valueOf(event.getCapacity()),
                        XlsxWriter.plain(event.getTicketPrice()),
                        event.getOrganizerId() == null ? "" : event.getOrganizerId().toString()));
                writer.write("\r\n");
            }
            writer.flush();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        return bytes.toByteArray();
    }

    public byte[] xlsx(AppUser viewer, ExportFilter filter) {
        List<SchoolEvent> events = searchService.allMatching(viewer,
                filter.query(), filter.category(), filter.status(), filter.from(), filter.to());
        List<List<String>> rows = new java.util.ArrayList<>();
        rows.add(List.of("Title", "Category", "Status", "Location", "StartsAt", "EndsAt",
                "Capacity", "TicketPrice", "OrganizerId"));
        for (SchoolEvent event : events) {
            rows.add(List.of(
                    event.getTitle(),
                    event.getCategory(),
                    event.getStatus().name(),
                    event.getLocation(),
                    XlsxWriter.iso(event.getStartsAt()),
                    XlsxWriter.iso(event.getEndsAt()),
                    String.valueOf(event.getCapacity()),
                    XlsxWriter.plain(event.getTicketPrice()),
                    event.getOrganizerId() == null ? "" : event.getOrganizerId().toString()));
        }
        return XlsxWriter.write("Events", rows);
    }

    private static String csv(String raw) {
        String value = raw == null ? "" : raw;
        if (value.contains(";") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    public record ExportFilter(String query, String category, String status,
                               LocalDateTime from, LocalDateTime to) {
    }

    public static ExportFilter filter(String query, String category, String status,
                                      LocalDateTime from, LocalDateTime to) {
        return new ExportFilter(emptyToNull(query), emptyToNull(category), emptyToNull(status), from, to);
    }

    private static String emptyToNull(String raw) {
        return raw == null || raw.isBlank() ? null : raw;
    }
}
