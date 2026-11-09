package com.hades.events.services;

import com.hades.events.exceptions.BadRequestException;
import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.SchoolEvent;
import com.hades.events.repositories.EventRepository;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Batch import from CSV/XLSX with preview mode, duplicate detection and atomic
 * commit (task 07): in atomic mode nothing is saved when any row is invalid.
 */
@Service
public class ImportService {
    private final EventRepository eventRepository;

    public ImportService(EventRepository eventRepository) {
        this.eventRepository = eventRepository;
    }

    public ImportReport preview(AppUser actor, String filename, byte[] content) {
        List<EventRow> rows = parseAndValidate(filename, content, actor);
        return new ImportReport(rows.size(), countValid(rows), List.copyOf(rows));
    }

    @Transactional
    public ImportReport commit(AppUser actor, String filename, byte[] content) {
        List<EventRow> rows = parseAndValidate(filename, content, actor);
        if (rows.isEmpty()) {
            throw new BadRequestException("The import file contains no data rows.");
        }
        boolean anyProblem = rows.stream().anyMatch(row -> !row.valid());
        if (anyProblem) {
            // Atomic mode: the report explains each rejected row and nothing is persisted.
            throw new BadRequestException("Import rejected in atomic mode; see the row report.");
        }
        for (EventRow row : rows) {
            eventRepository.insert(row.event());
        }
        return new ImportReport(rows.size(), countValid(rows), List.copyOf(rows));
    }

    private long countValid(List<EventRow> rows) {
        return rows.stream().filter(EventRow::valid).count();
    }

    private List<EventRow> parseAndValidate(String filename, byte[] content, AppUser actor) {
        if (content == null || content.length == 0) {
            throw new BadRequestException("An import file is required.");
        }
        String name = filename == null ? "" : filename.toLowerCase();
        List<String[]> rawRows;
        if (name.endsWith(".xlsx")) {
            rawRows = parseXlsx(content);
        } else if (name.endsWith(".csv") || name.endsWith(".txt")) {
            rawRows = parseCsv(new String(content, StandardCharsets.UTF_8));
        } else {
            throw new BadRequestException("Only .csv and .xlsx files can be imported.");
        }
        if (rawRows.isEmpty()) {
            throw new BadRequestException("The import file contains no rows.");
        }
        List<EventRow> rows = new ArrayList<>();
        Set<String> batchKeys = new HashSet<>();
        for (int index = 1; index < rawRows.size(); index++) {
            rows.add(validate(actor, rawRows.get(index), index + 1, batchKeys));
        }
        return rows;
    }

    private EventRow validate(AppUser actor, String[] cells, int line, Set<String> batchKeys) {
        String title = cell(cells, 0).strip();
        String category = cell(cells, 1).isBlank() ? "General" : cell(cells, 1).strip();
        String location = cell(cells, 2).strip();
        String capacityRaw = cell(cells, 3).strip();
        String priceRaw = cell(cells, 4).strip();
        String startsRaw = cell(cells, 5).strip();
        String endsRaw = cell(cells, 6).strip();

        EventForm form = new EventForm();
        form.setOrganizerId(actor.getId());
        form.setTitle(title);
        form.setCategory(category);
        form.setLocation(location);
        List<String> problems = new ArrayList<>();
        if (title.isBlank()) {
            problems.add("title is required");
        }
        int capacity = 20;
        if (!capacityRaw.isBlank()) {
            try {
                capacity = Integer.parseInt(capacityRaw);
                if (capacity < 1) {
                    problems.add("capacity must be at least 1");
                }
            } catch (NumberFormatException failure) {
                problems.add("capacity is not a number");
                capacity = -1;
            }
        }
        BigDecimal price = BigDecimal.ZERO;
        if (!priceRaw.isBlank()) {
            try {
                price = new BigDecimal(priceRaw);
                if (price.signum() < 0) {
                    problems.add("ticket price must not be negative");
                }
            } catch (NumberFormatException failure) {
                problems.add("ticket price is not a number");
                price = new BigDecimal("-1");
            }
        }
        LocalDateTime starts = null;
        LocalDateTime ends = null;
        try {
            if (!startsRaw.isBlank()) {
                starts = LocalDateTime.parse(startsRaw, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
            }
            if (!endsRaw.isBlank()) {
                ends = LocalDateTime.parse(endsRaw, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
            }
        } catch (DateTimeParseException failure) {
            problems.add("dates must use yyyy-MM-ddTHH:mm format");
            starts = null;
        }
        if (starts == null) {
            if (startsRaw.isBlank()) {
                problems.add("start date is required");
            }
        }
        if (starts != null && ends == null) {
            ends = starts.plusHours(2);
        }
        if (starts != null && ends != null && ends.isBefore(starts)) {
            problems.add("end date must be after the start date");
        }

        String key = title.toLowerCase() + "@" + (starts == null ? "" : starts.toString());
        if (starts != null && looksDuplicate(title, key, starts, batchKeys)) {
            problems.add("duplicate event: same title and start time already exist");
        } else if (!problems.isEmpty()) {
            problems.add("duplicate check skipped because the row has errors");
        } else {
            batchKeys.add(key);
        }

        if (!problems.isEmpty()) {
            return new EventRow(line, false, String.join("; ", problems), null);
        }
        form.setStartsAt(starts);
        form.setEndsAt(ends);
        form.setCapacity(capacity);
        form.setTicketPrice(price.max(BigDecimal.ZERO));
        // imported rows start as drafts; publishing stays an organizer decision
        SchoolEvent event = new SchoolEvent();
        event.setOrganizerId(actor.getId());
        event.setTitle(title);
        event.setDescription("Imported row");
        event.setCategory(category);
        event.setStartsAt(starts);
        event.setEndsAt(ends);
        event.setLocation(location);
        event.setCapacity(capacity);
        event.setTicketPrice(price.max(BigDecimal.ZERO));
        return new EventRow(line, true, "ok", event);
    }

    private boolean looksDuplicate(String title, String key, LocalDateTime startsAt, Set<String> batchKeys) {
        if (batchKeys.contains(key)) {
            return true;
        }
        Integer count = eventRepository.countByTitleAndStartsAt(title, startsAt);
        return count != null && count > 0;
    }

    private String cell(String[] cells, int index) {
        return index < cells.length && cells[index] != null ? cells[index] : "";
    }

    private List<String[]> parseCsv(String content) {
        List<String[]> rows = new ArrayList<>();
        content = content.replace("\uFEFF", "");
        for (String rawLine : content.split("\r?\n")) {
            if (rawLine.isBlank()) {
                continue;
            }
            rows.add(new CsvLine(rawLine).cells());
        }
        return rows;
    }

    /** Minimal CSV tokenizer honoring double quotes and escaped quotes. */
    private static final class CsvLine {
        private String[] cells;

        CsvLine(String line) {
            cells = splitCells(line);
        }

        String[] cells() {
            return cells;
        }

        private static String[] splitCells(String line) {
            List<String> cells = new ArrayList<>();
            StringBuilder current = new StringBuilder();
            boolean inQuotes = false;
            for (int index = 0; index < line.length(); index++) {
                char character = line.charAt(index);
                if (inQuotes) {
                    if (character == '"') {
                        if (index + 1 < line.length() && line.charAt(index + 1) == '"') {
                            current.append('"');
                            index++;
                        } else {
                            inQuotes = false;
                        }
                    } else {
                        current.append(character);
                    }
                } else if (character == '"') {
                    inQuotes = true;
                } else if (character == ';' || character == ',') {
                    cells.add(current.toString());
                    current.setLength(0);
                } else {
                    current.append(character);
                }
            }
            cells.add(current.toString());
            return cells.toArray(String[]::new);
        }
    }

    /**
     * Minimal XLSX reader on the standard library: reads xl/worksheets/sheet1.xml and
     * xl/sharedStrings.xml with the JDK StAX parser.
     */
    private List<String[]> parseXlsx(byte[] content) {
        String sharedXml = null;
        String sheetXml = null;
        try (InputStream in = new ByteArrayInputStream(content); ZipInputStream zip = new ZipInputStream(in)) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String entryName = entry.getName().toLowerCase();
                if (entryName.equals("xl/sharedstrings.xml")) {
                    sharedXml = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
                } else if (entryName.equals("xl/worksheets/sheet1.xml")) {
                    sheetXml = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
                }
            }
        } catch (IOException exception) {
            throw new BadRequestException("The XLSX file cannot be read.");
        }
        if (sheetXml == null) {
            throw new BadRequestException("The XLSX file has no sheet1 worksheet.");
        }
        List<String> shared = sharedXml == null ? List.of() : parseSharedStrings(sharedXml);
        return parseSheet(sheetXml, shared);
    }

    private List<String> parseSharedStrings(String xml) {
        List<String> values = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inText = false;
        for (int index = 0; index < xml.length(); index++) {
            char character = xml.charAt(index);
            if (character == '<') {
                boolean close = index + 1 < xml.length() && xml.charAt(index + 1) == '/';
                inText = !close && !inText;
                if (close && current.length() > 0) {
                    values.add(current.toString());
                    current.setLength(0);
                }
                while (index < xml.length() && xml.charAt(index) != '>') {
                    index++;
                }
            } else if (inText) {
                current.append(character);
            }
        }
        if (current.length() > 0) {
            values.add(current.toString());
        }
        return values;
    }

    private List<String[]> parseSheet(String xml, List<String> shared) {
        List<String[]> rows = new ArrayList<>();
        List<String> rowCells = new ArrayList<>();
        String cellType = "";
        String cellValue = "";
        for (int index = 0; index < xml.length(); index++) {
            if (xml.charAt(index) != '<') {
                continue;
            }
            int end = xml.indexOf('>', index);
            if (end < 0) {
                break;
            }
            String tag = xml.substring(index + 1, end);
            if (tag.startsWith("row ")) {
                rowCells = new ArrayList<>();
            } else if (tag.startsWith("/row")) {
                if (!rowCells.isEmpty()) {
                    rows.add(rowCells.toArray(String[]::new));
                }
                rowCells = new ArrayList<>();
            } else if (tag.startsWith("c ")) {
                cellType = attribute(tag, "t");
                cellValue = "";
            } else if (tag.startsWith("/c")) {
                String resolved = cellValue;
                if ("s".equals(cellType)) {
                    try {
                        int sharedIndex = Integer.parseInt(cellValue.trim());
                        resolved = sharedIndex >= 0 && sharedIndex < shared.size() ? shared.get(sharedIndex) : "";
                    } catch (NumberFormatException ignored) {
                        resolved = cellValue;
                    }
                }
                rowCells.add(resolved);
                cellType = "";
            } else if (tag.startsWith("v")) {
                int textEnd = xml.indexOf("</v>", index);
                if (textEnd < 0) {
                    textEnd = xml.length();
                }
                cellValue = xml.substring(index + 1, textEnd);
                index = textEnd + "</v>".length() - 1;
            }
        }
        return rows;
    }

    private static String attribute(String tag, String name) {
        int at = tag.indexOf(name + "=\"");
        if (at < 0) {
            return "";
        }
        int start = at + name.length() + 2;
        int end = tag.indexOf('"', start);
        return end < 0 ? "" : tag.substring(start, end);
    }

    public record EventRow(int line, boolean valid, String message, SchoolEvent event) {
    }

    public record ImportReport(long totalRows, long validRows, List<EventRow> rows) {
        public boolean allValid() {
            return totalRows == validRows;
        }
    }
}
