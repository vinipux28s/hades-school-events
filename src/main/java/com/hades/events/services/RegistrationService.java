package com.hades.events.services;

import com.hades.events.models.EventStatus;
import com.hades.events.models.NotificationType;
import com.hades.events.models.Registration;
import com.hades.events.models.RegistrationStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.EventRepository;
import com.hades.events.repositories.RegistrationRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RegistrationService {
    private final EventRepository eventRepository;
    private final RegistrationRepository registrationRepository;
    private final UserService userService;
    private final NotificationService notificationService;

    public RegistrationService(
            EventRepository eventRepository,
            RegistrationRepository registrationRepository,
            UserService userService,
            NotificationService notificationService) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.userService = userService;
        this.notificationService = notificationService;
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public synchronized Registration register(UUID eventId, UUID userId) {
        UserRole role = userService.get(userId).getRole();
        if (role != UserRole.STUDENT && role != UserRole.USER) {
            throw new IllegalStateException("Only students can register for events.");
        }
        SchoolEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new IllegalArgumentException("Event not found."));

        if (event.getStatus() != EventStatus.PUBLISHED) {
            throw new IllegalStateException("Only published events accept registrations.");
        }
        if (event.getDeletedAt() != null) {
            throw new IllegalStateException("Deleted events do not accept registrations.");
        }

        registrationRepository.findActiveByUserAndEvent(userId, eventId)
                .ifPresent(registration -> {
                    throw new IllegalStateException("This user already has an active registration.");
                });

        long occupiedSeats = registrationRepository.countByEventAndStatuses(
                eventId, RegistrationStatus.CONFIRMED, RegistrationStatus.ATTENDED);

        Registration registration = new Registration();
        registration.setUserId(userId);
        registration.setEventId(eventId);
        if (occupiedSeats < event.getCapacity()) {
            registration.setStatus(RegistrationStatus.CONFIRMED);
            registration.setConfirmedAt(Instant.now());
            notificationService.notify(
                    userId,
                    eventId,
                    NotificationType.REGISTRATION_CONFIRMED,
                    "Registration confirmed for " + event.getTitle(),
                    "You have a confirmed spot.");
        } else {
            registration.setStatus(RegistrationStatus.WAITLISTED);
            notificationService.notify(
                    userId,
                    eventId,
                    NotificationType.REGISTRATION_WAITLISTED,
                    "Waitlisted for " + event.getTitle(),
                    "You are on the FIFO waitlist.");
        }

        return registrationRepository.save(registration);
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public synchronized void cancel(UUID registrationId, UUID userId) {
        Registration registration = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new IllegalArgumentException("Registration not found."));
        if (!registration.getUserId().equals(userId)) {
            throw new IllegalStateException("Students can cancel only their own registrations.");
        }
        if (registration.getStatus() == RegistrationStatus.ATTENDED) {
            throw new IllegalStateException("Attended registrations cannot be cancelled.");
        }
        if (registration.getStatus() == RegistrationStatus.CANCELLED) {
            return;
        }

        SchoolEvent event = eventRepository.findById(registration.getEventId())
                .orElseThrow(() -> new IllegalArgumentException("Event not found."));
        boolean freedSeat = registration.getStatus() == RegistrationStatus.CONFIRMED;
        registration.setStatus(RegistrationStatus.CANCELLED);
        registration.setCancelledAt(Instant.now());
        registration.setConfirmedAt(null);
        registrationRepository.save(registration);
        notificationService.notify(
                userId,
                event.getId(),
                NotificationType.REGISTRATION_CANCELLED,
                "Registration cancelled for " + event.getTitle(),
                "Your registration has been cancelled.");

        if (freedSeat) {
            promoteNextWaitlisted(event);
        }
    }

    public List<Registration> forUser(UUID userId) {
        return registrationRepository.findByUserId(userId);
    }

    public List<RegistrationView> forUserView(UUID userId) {
        return registrationRepository.findByUserId(userId).stream()
                .map(registration -> new RegistrationView(
                        registration,
                        eventRepository.findById(registration.getEventId()).orElseThrow(),
                        waitlistPosition(registration)))
                .toList();
    }

    public List<RegistrationView> forEventView(UUID eventId) {
        return registrationRepository.findByEventId(eventId).stream()
                .map(registration -> new RegistrationView(
                        registration,
                        eventRepository.findById(registration.getEventId()).orElseThrow(),
                        waitlistPosition(registration)))
                .toList();
    }

    private void promoteNextWaitlisted(SchoolEvent event) {
        registrationRepository.findByEventAndStatus(event.getId(), RegistrationStatus.WAITLISTED)
                .stream()
                .findFirst()
                .ifPresent(registration -> {
                    registration.setStatus(RegistrationStatus.CONFIRMED);
                    registration.setConfirmedAt(Instant.now());
                    registrationRepository.save(registration);
                    notificationService.notify(
                            registration.getUserId(),
                            event.getId(),
                            NotificationType.WAITLIST_PROMOTED,
                            "You have a spot for " + event.getTitle(),
                            "You were promoted from the waitlist.");
                });
    }

    private Integer waitlistPosition(Registration registration) {
        if (registration.getStatus() != RegistrationStatus.WAITLISTED) {
            return null;
        }

        List<Registration> waitlist = registrationRepository.findByEventAndStatus(
                registration.getEventId(), RegistrationStatus.WAITLISTED);
        for (int index = 0; index < waitlist.size(); index++) {
            if (waitlist.get(index).getId().equals(registration.getId())) {
                return index + 1;
            }
        }
        return null;
    }

    public record RegistrationView(Registration registration, SchoolEvent event, Integer waitlistPosition) {
    }
}
