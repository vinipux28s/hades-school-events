package com.hades.events.services;

import com.hades.events.models.NotificationType;
import com.hades.events.models.RegistrationStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.repositories.DecisionRepository;
import com.hades.events.repositories.EventRepository;
import com.hades.events.repositories.RegistrationRepository;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Scheduled reminder job (task 10). Every run is idempotent: an event gets at most
 * one reminder row thanks to a unique index and a pre-check, so re-running never
 * duplicates notifications. Runs are logged via slf4j.
 */
@Service
public class ReminderService {
    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);

    private final EventRepository eventRepository;
    private final RegistrationRepository registrationRepository;
    private final DecisionRepository decisionRepository;
    private final NotificationService notificationService;
    private final ZoneId timeZone;
    private final long reminderWindowHours;

    public ReminderService(
            EventRepository eventRepository,
            RegistrationRepository registrationRepository,
            DecisionRepository decisionRepository,
            NotificationService notificationService,
            @Value("${app.reminder.window-hours:24}") long reminderWindowHours) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.decisionRepository = decisionRepository;
        this.notificationService = notificationService;
        this.timeZone = ZoneId.systemDefault();
        this.reminderWindowHours = reminderWindowHours;
    }

    public int windowHours() {
        return (int) reminderWindowHours;
    }

    /** Manual and scheduled triggers share the same idempotent core. */
    @Transactional
    public int sendDueReminders(String runner) {
        Instant now = Instant.now();
        List<UUID> candidateIds = decisionRepository.reminderCandidates(
                now, now.plus(java.time.Duration.ofHours(reminderWindowHours)), 100);
        int sent = 0;
        for (UUID eventId : candidateIds) {
            if (!decisionRepository.insertReminder(UUID.randomUUID(), eventId, null, runner, Instant.now())) {
                continue; // another run already claimed this event
            }
            SchoolEvent event = eventRepository.findById(eventId).orElse(null);
            if (event == null) {
                continue;
            }
            registrarNotifications(event);
            sent++;
            log.info("Reminder sent runner={} event={} title={} startsAt={}",
                    runner, eventId, event.getTitle(), event.getStartsAt());
        }
        log.info("Reminder run finished runner={} candidates={} sent={}", runner, candidateIds.size(), sent);
        return sent;
    }

    @Scheduled(initialDelay = 600_000, fixedDelay = 1_800_000)
    public void scheduledRun() {
        sendDueReminders("scheduled");
        processOverdue("scheduled");
    }

    /**
     * Overdue handling (task 10): events whose end time has passed are processed once.
     * The overdue log makes repeated runs idempotent.
     */
    @Transactional
    public int processOverdue(String runner) {
        Instant now = Instant.now();
        List<UUID> overdue = decisionRepository.overdueCandidates(now, 100);
        int processed = 0;
        for (UUID eventId : overdue) {
            if (!decisionRepository.markOverdueProcessed(eventId, now)) {
                continue;
            }
            SchoolEvent event = eventRepository.findById(eventId).orElse(null);
            if (event == null) {
                continue;
            }
            notificationService.notify(
                    event.getOrganizerId(),
                    event.getId(),
                    NotificationType.EVENT_OVERDUE,
                    "Event is overdue: " + event.getTitle(),
                    "The event ended at " + event.getEndsAt() + ". Review attendance and close the record.");
            processed++;
            log.info("Overdue event processed runner={} event={} title={} endsAt={}",
                    runner, eventId, event.getTitle(), event.getEndsAt());
        }
        log.info("Overdue run finished runner={} candidates={} processed={}",
                runner, overdue.size(), processed);
        return processed;
    }

    private void registrarNotifications(SchoolEvent event) {
        registrationRepository.findByEventId(event.getId()).stream()
                .filter(registration -> registration.getStatus() == RegistrationStatus.CONFIRMED
                        || registration.getStatus() == RegistrationStatus.WAITLISTED)
                .forEach(registration -> notificationService.notify(
                        registration.getUserId(),
                        event.getId(),
                        NotificationType.EVENT_REMINDER,
                        "Reminder: " + event.getTitle(),
                        "The event starts at " + event.getStartsAt() + ". "
                                + (registration.getStatus() == RegistrationStatus.WAITLISTED
                                ? "You are still waitlisted." : "Your seat is confirmed.")));
        notificationService.notify(
                event.getOrganizerId(),
                event.getId(),
                NotificationType.EVENT_REMINDER,
                "Upcoming: " + event.getTitle(),
                "Your event starts at " + event.getStartsAt() + ".");
    }
}
