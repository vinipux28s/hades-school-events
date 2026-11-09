package com.hades.events.services;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.EventStatus;
import com.hades.events.models.EventRevision;
import com.hades.events.models.NotificationType;
import com.hades.events.models.RegistrationStatus;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.DecisionRepository;
import com.hades.events.repositories.EventRepository;
import com.hades.events.repositories.RegistrationRepository;
import com.hades.events.repositories.RevisionRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EventService {
    private final EventRepository eventRepository;
    private final RegistrationRepository registrationRepository;
    private final UserService userService;
    private final NotificationService notificationService;
    private final RevisionRepository revisionRepository;
    private final AuditService auditService;
    private final AccessPolicy accessPolicy;
    private final DecisionRepository decisionRepository;

    public EventService(
            EventRepository eventRepository,
            RegistrationRepository registrationRepository,
            UserService userService,
            NotificationService notificationService,
            RevisionRepository revisionRepository,
            AuditService auditService,
            AccessPolicy accessPolicy,
            DecisionRepository decisionRepository) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.userService = userService;
        this.notificationService = notificationService;
        this.revisionRepository = revisionRepository;
        this.auditService = auditService;
        this.accessPolicy = accessPolicy;
        this.decisionRepository = decisionRepository;
    }

    /** Legacy entry point kept for seeds and existing internal callers; actor is the seeded organizer. */
    public SchoolEvent create(EventForm form) {
        return create(form, userService.get(form.getOrganizerId()));
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent create(EventForm form, AppUser actor) {
        accessPolicy.requireCreateEvents(actor);
        if (actor.getId().equals(form.getOrganizerId())) {
            form.setOrganizerId(actor.getId());
        } else if (actor.getRole() != UserRole.ADMIN && actor.getRole() != UserRole.SUPER_ADMIN) {
            throw new AccessDeniedAppException("Organizers can only create events for themselves.");
        }
        normalize(form);
        SchoolEvent event = new SchoolEvent();
        event.setOrganizerId(form.getOrganizerId());
        event.setTitle(form.getTitle());
        event.setDescription(form.getDescription());
        event.setCategory(form.getCategory());
        event.setStartsAt(form.getStartsAt());
        event.setEndsAt(form.getEndsAt());
        event.setLocation(form.getLocation());
        event.setCapacity(Math.max(1, form.getCapacity()));
        event.setTicketPrice(form.getTicketPrice().max(BigDecimal.ZERO));
        event.setStatus(form.isPublished() ? EventStatus.PUBLISHED : EventStatus.DRAFT);
        eventRepository.insert(event);
        recordInitialRevision(event, actor);
        auditService.record(
                actor.getId(), actor.getDisplayName(), "CREATE", "Event", event.getId(),
                EventSnapshots.encode(event));
        if (event.getStatus() == EventStatus.PUBLISHED) {
            decisionRepository.insertDecision(UUID.randomUUID(), event.getId(), actor.getId(),
                    actor.getDisplayName(), EventStatus.DRAFT.name(), EventStatus.PUBLISHED.name(), Instant.now());
            notifyPublished(event);
        }
        return event;
    }

    public SchoolEvent get(UUID id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Event not found."));
    }

    public SchoolEvent getLive(UUID id) {
        return accessPolicy.requireLiveEvent(id);
    }

    @Cacheable(cacheNames = "eventViews", key = "'all'")
    public List<EventView> listViews() {
        return eventRepository.findAll().stream()
                .map(this::toView)
                .toList();
    }

    public List<SchoolEvent> getAll() {
        return eventRepository.findAll();
    }

    public EventView view(UUID id) {
        return toView(getLive(id));
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent update(AppUser actor, UUID eventId, EventForm form, Long expectedLockVersion) {
        SchoolEvent event = accessPolicy.requireEditableEvent(actor, eventId);
        if (event.getDeletedAt() != null) {
            throw new NotFoundException("Event not found.");
        }
        if (expectedLockVersion != null && expectedLockVersion != event.getLockVersion()) {
            throw new com.hades.events.exceptions.OptimisticLockConflictException(
                    "The event was changed by another user. Reload the event and try again.");
        }
        SchoolEvent before = copyOf(event);
        normalize(form);
        event.setTitle(form.getTitle());
        event.setDescription(form.getDescription());
        event.setCategory(form.getCategory());
        event.setStartsAt(form.getStartsAt());
        event.setEndsAt(form.getEndsAt());
        event.setLocation(form.getLocation());
        event.setCapacity(Math.max(1, form.getCapacity()));
        event.setTicketPrice(form.getTicketPrice().max(BigDecimal.ZERO));
        event.setUpdatedAt(Instant.now());
        eventRepository.save(event);
        recordRevision(event, actor, "edit");
        auditService.record(actor.getId(), actor.getDisplayName(), "UPDATE", "Event", event.getId(),
                EventSnapshots.diff(before, event));
        notifyOrganizer(event, NotificationType.EVENT_PUBLISHED,
                event.getTitle() + " was updated",
                "The event details were changed.");
        return event;
    }

    /**
     * Workflow transition from the configured state machine (task 09).
     * Invalid transitions are blocked with a clear message, approval steps need admins,
     * and every transition is written to decisions, revisions, and the audit log.
     */
    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent transition(AppUser actor, UUID eventId, EventStatus target, Long expectedLockVersion) {
        SchoolEvent event = accessPolicy.requireLiveEvent(eventId);
        if (actor == null) {
            throw new AccessDeniedAppException("Login is required.");
        }
        if (!accessPolicy.canEditEvent(actor, event)) {
            throw new AccessDeniedAppException("You are not allowed to manage this event.");
        }
        boolean actorIsAdmin = actor.getRole() == UserRole.ADMIN || actor.getRole() == UserRole.SUPER_ADMIN;
        WorkflowRules.assertTransitionPossible(event.getStatus(), target, actorIsAdmin, eventId);
        if (expectedLockVersion != null && expectedLockVersion != event.getLockVersion()) {
            throw new com.hades.events.exceptions.OptimisticLockConflictException(
                    "The event was changed by another user. Reload the event and try again.");
        }
        EventStatus from = event.getStatus();
        event.setStatus(target);
        event.setUpdatedAt(Instant.now());
        eventRepository.save(event);
        decisionRepository.insertDecision(
                UUID.randomUUID(), event.getId(), actor.getId(), actor.getDisplayName(),
                from.name(), target.name(), Instant.now());
        recordRevision(event, actor, "workflow " + from + " -> " + target);
        auditService.record(actor.getId(), actor.getDisplayName(), "WORKFLOW", "Event", event.getId(),
                "status: " + from + " -> " + target);
        if (target == EventStatus.PUBLISHED) {
            notifyPublished(event);
        }
        if (target == EventStatus.CANCELLED) {
            notifyCancelled(event);
        }
        return event;
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent softDelete(AppUser actor, UUID eventId) {
        SchoolEvent event = accessPolicy.requireEditableEvent(actor, eventId);
        if (event.getDeletedAt() != null) {
            throw new NotFoundException("Event not found.");
        }
        Instant now = Instant.now();
        event.setDeletedAt(now);
        event.setDeletedBy(actor.getId());
        event.setUpdatedAt(now);
        eventRepository.save(event);
        recordRevision(event, actor, "soft delete");
        auditService.record(actor.getId(), actor.getDisplayName(), "SOFT_DELETE", "Event", event.getId(),
                "title: '" + event.getTitle() + "'");
        return event;
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent restore(AppUser actor, UUID eventId) {
        SchoolEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new NotFoundException("Event not found."));
        boolean admin = accessPolicy.canManageUsers(actor);
        boolean owner = event.getOrganizerId().equals(actor.getId());
        boolean originalDeleter = actor.getId().equals(event.getDeletedBy());
        if (!admin && !owner && !originalDeleter) {
            throw new AccessDeniedAppException("Only administrators or the original deleter can restore this event.");
        }
        event.setDeletedAt(null);
        event.setDeletedBy(null);
        event.setUpdatedAt(Instant.now());
        eventRepository.save(event);
        recordRevision(event, actor, "restore");
        auditService.record(actor.getId(), actor.getDisplayName(), "RESTORE", "Event", event.getId(),
                "title: '" + event.getTitle() + "'");
        return event;
    }

    public List<SchoolEvent> trash(AppUser actor) {
        if (accessPolicy.canManageUsers(actor)) {
            return eventRepository.findDeleted();
        }
        return eventRepository.findDeleted().stream()
                .filter(event -> event.getOrganizerId().equals(actor.getId())
                        || actor.getId().equals(event.getDeletedBy()))
                .toList();
    }

    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public void purge(AppUser actor, UUID eventId) {
        if (!accessPolicy.canHardDelete(actor)) {
            throw new AccessDeniedAppException("Only administrators can permanently delete events.");
        }
        SchoolEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new NotFoundException("Event not found."));
        if (event.getDeletedAt() == null) {
            throw new com.hades.events.exceptions.BadRequestException(
                    "Only soft-deleted events can be permanently deleted.");
        }
        auditService.record(actor.getId(), actor.getDisplayName(), "PURGE", "Event", event.getId(),
                "title: '" + event.getTitle() + "'");
        eventRepository.purge(eventId);
    }

    @Transactional
    public EventRevision recordRevision(SchoolEvent event, AppUser actor, String note) {
        EventRevision revision = new EventRevision();
        revision.setEventId(event.getId());
        revision.setRevisionNumber(revisionRepository.nextRevisionNumber(event.getId()));
        revision.setSnapshot(EventSnapshots.encode(event));
        revision.setChangedBy(actor == null ? null : actor.getId());
        revision.setChangedByName(actor == null || actor.getDisplayName().isBlank() ? "system" : actor.getDisplayName());
        revision.setNote(note);
        return revisionRepository.save(revision);
    }

    private void recordInitialRevision(SchoolEvent event, AppUser actor) {
        recordRevision(event, actor, "created");
    }

    public List<EventRevision> revisions(UUID eventId) {
        return revisionRepository.findByEventId(eventId);
    }

    /** Rollback (task 08): applies an old snapshot as a NEW revision; history is never destroyed. */
    @CacheEvict(cacheNames = "eventViews", allEntries = true)
    @Transactional
    public SchoolEvent rollback(AppUser actor, UUID eventId, UUID revisionId) {
        SchoolEvent event = accessPolicy.requireEditableEvent(actor, eventId);
        EventRevision revision = revisionRepository.findById(revisionId)
                .orElseThrow(() -> new NotFoundException("Revision not found."));
        if (!revision.getEventId().equals(eventId)) {
            throw new com.hades.events.exceptions.BadRequestException("Revision does not belong to this event.");
        }
        SchoolEvent before = copyOf(event);
        EventStatus statusBefore = event.getStatus();
        long lockBefore = event.getLockVersion();
        EventSnapshots.apply(event, revision.getSnapshot());
        event.setStatus(statusBefore);
        event.setLockVersion(lockBefore);
        event.setUpdatedAt(Instant.now());
        eventRepository.save(event);
        recordRevision(event, actor, "rollback to revision " + revision.getRevisionNumber());
        auditService.record(actor.getId(), actor.getDisplayName(), "ROLLBACK", "Event", event.getId(),
                EventSnapshots.diff(before, event));
        return event;
    }

    public List<SchoolEvent> filter(LocalDateTime rangeStart, LocalDateTime rangeEnd) {
        return eventRepository.filter(rangeStart, rangeEnd);
    }

    private void normalize(EventForm form) {
        form.setTitle(clean(form.getTitle()));
        form.setDescription(clean(form.getDescription()));
        form.setCategory(cleanOrDefault(form.getCategory(), "General"));
        form.setLocation(clean(form.getLocation()));
    }

    private String clean(String value) {
        return value == null ? "" : value.strip();
    }

    private String cleanOrDefault(String value, String fallback) {
        String cleaned = clean(value);
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    private void notifyPublished(SchoolEvent event) {
        notificationService.notify(
                event.getOrganizerId(),
                event.getId(),
                NotificationType.EVENT_PUBLISHED,
                event.getTitle() + " was published",
                "Students can now register for this event.");
    }

    private void notifyOrganizer(SchoolEvent event, NotificationType type, String title, String body) {
        try {
            notificationService.notify(event.getOrganizerId(), event.getId(), type, title, body);
        } catch (RuntimeException ignored) {
            // reporting to the organizer must never break the business flow
        }
    }

    private void notifyCancelled(SchoolEvent event) {
        registrationRepository.findByEventId(event.getId()).stream()
                .filter(registration -> registration.getStatus() == RegistrationStatus.CONFIRMED
                        || registration.getStatus() == RegistrationStatus.WAITLISTED)
                .forEach(registration -> notificationService.notify(
                        registration.getUserId(),
                        event.getId(),
                        NotificationType.EVENT_CANCELLED,
                        event.getTitle() + " was cancelled",
                        "The organizer cancelled this event."));
    }

    EventView toView(SchoolEvent event) {
        AppUser organizer = userService.get(event.getOrganizerId());
        long confirmed = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.CONFIRMED);
        long attended = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.ATTENDED);
        long waitlisted = registrationRepository.countByEventAndStatuses(
                event.getId(), RegistrationStatus.WAITLISTED);
        return new EventView(event, organizer, confirmed, attended, waitlisted);
    }

    static SchoolEvent copyOf(SchoolEvent source) {
        SchoolEvent copy = new SchoolEvent();
        copy.setId(source.getId());
        copy.setOrganizerId(source.getOrganizerId());
        copy.setTitle(source.getTitle());
        copy.setDescription(source.getDescription());
        copy.setCategory(source.getCategory());
        copy.setStartsAt(source.getStartsAt());
        copy.setEndsAt(source.getEndsAt());
        copy.setLocation(source.getLocation());
        copy.setCapacity(source.getCapacity());
        copy.setTicketPrice(source.getTicketPrice());
        copy.setStatus(source.getStatus());
        copy.setCreatedAt(source.getCreatedAt());
        copy.setUpdatedAt(source.getUpdatedAt());
        copy.setLockVersion(source.getLockVersion());
        copy.setDeletedAt(source.getDeletedAt());
        copy.setDeletedBy(source.getDeletedBy());
        copy.setReminderSentAt(source.getReminderSentAt());
        return copy;
    }

    public record EventView(
            SchoolEvent event,
            AppUser organizer,
            long confirmedCount,
            long attendedCount,
            long waitlistCount) {
    }
}
