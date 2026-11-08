package com.hades.events.services;

import com.hades.events.services.ReportService.EventReport;
import com.hades.events.services.ReportService.Report;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.math.RoundingMode;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.springframework.stereotype.Service;

@Service
public class PdfReportService {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    public byte[] render(Report report) {
        try (PDDocument document = new PDDocument();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDFont font = loadFont(document);
            Writer writer = new Writer(document, font);

            writer.heading("Отчет за събития");
            writer.line("Период: " + DAY.format(report.startDate()) + " - " + DAY.format(report.endDate()));
            writer.line("Събития: " + report.events().size());
            writer.line("Платени регистрации: " + report.totalPaidRegistrations());
            writer.line("Събрани средства: " + money(report.totalRevenue()));
            writer.gap();

            if (report.events().isEmpty()) {
                writer.line("Няма събития за този период.");
            } else {
                for (EventReport item : report.events()) {
                    writer.line(item.event().getTitle());
                    writer.line("Категория: " + item.event().getCategory()
                            + " | Начало: " + DATE.format(item.event().getStartsAt())
                            + " | Статус: " + item.event().getStatus());
                    writer.line("Цена: " + money(item.event().getTicketPrice())
                            + " | Платени регистрации: " + item.paidRegistrations()
                            + " | Събрани средства: " + money(item.revenue()));
                    writer.gap();
                }
            }

            writer.close();
            document.save(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Could not render report PDF", ex);
        }
    }

    private PDFont loadFont(PDDocument document) throws IOException {
        for (String path : List.of(
                "C:/Windows/Fonts/arial.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Regular.ttf",
                "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
                "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
                "/Library/Fonts/Arial Unicode.ttf",
                "/System/Library/Fonts/Supplemental/Arial Unicode.ttf")) {
            File file = new File(path);
            if (file.isFile()) {
                return PDType0Font.load(document, file);
            }
        }
        throw new IOException("No Unicode TrueType font found for PDF export");
    }

    private String money(java.math.BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP) + " BGN";
    }

    private static final class Writer {
        private final PDDocument document;
        private final PDFont font;
        private PDPageContentStream stream;
        private float y;

        private Writer(PDDocument document, PDFont font) throws IOException {
            this.document = document;
            this.font = font;
            addPage();
        }

        private void heading(String text) throws IOException {
            write(text, 18, 22);
            gap();
        }

        private void line(String text) throws IOException {
            write(text, 11, 15);
        }

        private void gap() throws IOException {
            y -= 8;
            if (y < 60) {
                addPage();
            }
        }


        private void write(String text, int size, int leading) throws IOException {
            for (String line : wrap(text, size)) {
                if (y < 60) {
                    addPage();
                }
                stream.beginText();
                stream.setFont(font, size);
                stream.newLineAtOffset(50, y);
                stream.showText(line);
                stream.endText();
                y -= leading;
            }
        }

        private List<String> wrap(String text, int size) throws IOException {
            List<String> lines = new java.util.ArrayList<>();
            StringBuilder line = new StringBuilder();
            for (String word : text.split(" ")) {
                String next = line.isEmpty() ? word : line + " " + word;
                if (width(next, size) <= 495 || line.isEmpty()) {
                    line = new StringBuilder(next);
                } else {
                    lines.add(line.toString());
                    line = new StringBuilder(word);
                }
            }
            lines.add(line.toString());
            return lines;
        }

        private float width(String text, int size) throws IOException {
            return font.getStringWidth(text) / 1000 * size;
        }

        private void addPage() throws IOException {
            if (stream != null) {
                stream.close();
            }
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            stream = new PDPageContentStream(document, page);
            y = page.getMediaBox().getHeight() - 50;
        }

        private void close() throws IOException {
            stream.close();
        }
    }
}
