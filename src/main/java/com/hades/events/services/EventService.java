package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.EventStatus;
import com.hades.events.models.NotificationType;
import com.hades.events.models.RegistrationStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.repositories.EventRepository;
import com.hades.events.repositories.RegistrationRepository;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class EventService {
    private final EventRepository eventRepository;
    private final RegistrationRepository registrationRepository;
    private final UserService userService;
    private final NotificationService notificationService;

    public EventService(
            EventRepository eventRepository,
            RegistrationRepository registrationRepository,
            UserService userService,
            NotificationService notificationService) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.userService = userService;
        this.notificationService = notificationService;
    }

    public SchoolEvent create(EventForm form) {
        SchoolEvent event = new SchoolEvent();
        event.setOrganizerId(form.getOrganizerId());
        event.setTitle(clean(form.getTitle()));
        event.setDescription(clean(form.getDescription()));
        event.setCategory(cleanOrDefault(form.getCategory(), "General"));
        event.setStartsAt(form.getStartsAt());
        event.setEndsAt(form.getEndsAt());
        event.setLocation(clean(form.getLocation()));
        event.setCapacity(Math.max(1, form.getCapacity()));
        event.setTicketPrice(form.getTicketPrice().max(BigDecimal.ZERO));
        event.setStatus(form.isPublished() ? EventStatus.PUBLISHED : EventStatus.DRAFT);
        eventRepository.save(event);

        if (event.getStatus() == EventStatus.PUBLISHED) {
            notificationService.notify(
                    event.getOrganizerId(),
                    event.getId(),
                    NotificationType.EVENT_PUBLISHED,
                    event.getTitle() + " was published",
                    "Students can now register for this event.");
        }

        return event;
    }

    public SchoolEvent get(UUID id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Event not found."));
    }

    public List<EventView> listViews() {
        return eventRepository.findAll().stream()
                .map(this::toView)
                .toList();
    }

    public List<SchoolEvent> getAll() {
        return eventRepository.findAll();
    }

    public EventView view(UUID id) {
        return toView(get(id));
    }

    public SchoolEvent publish(UUID id) {
        SchoolEvent event = get(id);
        if (event.getStatus() == EventStatus.DRAFT) {
            event.setStatus(EventStatus.PUBLISHED);
            event.setUpdatedAt(Instant.now());
            eventRepository.save(event);
            notificationService.notify(
                    event.getOrganizerId(),
                    event.getId(),
                    NotificationType.EVENT_PUBLISHED,
                    event.getTitle() + " was published",
                    "Students can now register for this event.");
        }
        return event;
    }

    public SchoolEvent cancel(UUID id) {
        SchoolEvent event = get(id);
        if (event.getStatus() != EventStatus.CANCELLED) {
            event.setStatus(EventStatus.CANCELLED);
            event.setUpdatedAt(Instant.now());
            eventRepository.save(event);
            registrationRepository.findByEventId(id).stream()
                    .filter(registration -> registration.getStatus() == RegistrationStatus.CONFIRMED
                            || registration.getStatus() == RegistrationStatus.WAITLISTED)
                    .forEach(registration -> notificationService.notify(
                            registration.getUserId(),
                            event.getId(),
                            NotificationType.EVENT_CANCELLED,
                            event.getTitle() + " was cancelled",
                            "The organizer cancelled this event."));
        }
        return event;
    }

    public List<SchoolEvent> filter(LocalDateTime rangeStart, LocalDateTime rangeEnd) {
        return eventRepository.filter(rangeStart, rangeEnd);
    }

    private EventView toView(SchoolEvent event) {
        AppUser organizer = userService.get(event.getOrganizerId());
        long confirmed = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.CONFIRMED);
        long attended = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.ATTENDED);
        long waitlisted = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.WAITLISTED);
        return new EventView(event, organizer, confirmed, attended, waitlisted);
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }

    private static String cleanOrDefault(String value, String fallback) {
        String cleaned = clean(value);
        return cleaned.isBlank() ? fallback : cleaned;
    }

    public record EventView(
            SchoolEvent event,
            AppUser organizer,
            long confirmedCount,
            long attendedCount,
            long waitlistCount) {
    }
}
