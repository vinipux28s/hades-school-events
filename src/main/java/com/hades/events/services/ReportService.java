package com.hades.events.services;

import com.hades.events.models.RegistrationStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.repositories.RegistrationRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ReportService {
    private final EventService eventService;
    private final RegistrationRepository registrationRepository;

    public ReportService(EventService eventService, RegistrationRepository registrationRepository) {
        this.eventService = eventService;
        this.registrationRepository = registrationRepository;
    }

    public Report build(String rawMonth, int rawMonthsBack) {
        int monthsBack = rawMonthsBack == 6 || rawMonthsBack == 12 ? rawMonthsBack : 1;
        YearMonth month = parseMonth(rawMonth);
        LocalDate startDate = month.minusMonths(monthsBack - 1L).atDay(1);
        LocalDate endDateExclusive = month.plusMonths(1).atDay(1);

        List<EventReport> events = eventService.filter(startDate.atStartOfDay(), endDateExclusive.atStartOfDay()).stream()
                .map(this::toReport)
                .toList();
        BigDecimal totalRevenue = events.stream()
                .map(EventReport::revenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long totalPaidRegistrations = events.stream()
                .mapToLong(EventReport::paidRegistrations)
                .sum();

        return new Report(month, monthsBack, startDate, endDateExclusive.minusDays(1), events, totalRevenue, totalPaidRegistrations);
    }

    private YearMonth parseMonth(String rawMonth) {
        if (rawMonth == null || rawMonth.isBlank()) {
            return YearMonth.now();
        }
        return YearMonth.parse(rawMonth);
    }

    private EventReport toReport(SchoolEvent event) {
        long paidRegistrations = registrationRepository.countByEventAndStatuses(
                event.getId(),
                RegistrationStatus.CONFIRMED,
                RegistrationStatus.ATTENDED);
        return new EventReport(event, paidRegistrations, event.getTicketPrice().multiply(BigDecimal.valueOf(paidRegistrations)));
    }

    public record Report(
            YearMonth selectedMonth,
            int monthsBack,
            LocalDate startDate,
            LocalDate endDate,
            List<EventReport> events,
            BigDecimal totalRevenue,
            long totalPaidRegistrations) {
    }

    public record EventReport(
            SchoolEvent event,
            long paidRegistrations,
            BigDecimal revenue) {
    }
}
