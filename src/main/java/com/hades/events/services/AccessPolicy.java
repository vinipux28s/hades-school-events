package com.hades.events.services;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.models.AppUser;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.EventRepository;
import java.util.EnumSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Single server-side authorization point (task 01).
 * Role mapping for the school domain (task 01):
 *   ADMIN / SUPER_ADMIN -> ADMIN rights (users, audit, moderation, hard delete)
 *   EDITOR / ORGANIZER  -> EDITOR rights (create/manage own events, workflow steps)
 *   USER / STUDENT / VET / RECEPTION -> USER rights (read, register, comment, collections)
 * The canonical roles required by the assignment are ADMIN, EDITOR and USER; the
 * domain-specific names remain aliases so existing data keeps working.
 */
@Service
public class AccessPolicy {
    private static final Set<UserRole> USER_MANAGEMENT_ROLES = EnumSet.of(UserRole.ADMIN, UserRole.SUPER_ADMIN);
    private static final Set<UserRole> EVENT_EDITOR_ROLES = EnumSet.of(
            UserRole.EDITOR, UserRole.ORGANIZER, UserRole.ADMIN, UserRole.SUPER_ADMIN);
    private static final Set<UserRole> AUDIT_READ_ROLES = EnumSet.of(UserRole.ADMIN, UserRole.SUPER_ADMIN);

    private final EventRepository eventRepository;

    public AccessPolicy(EventRepository eventRepository) {
        this.eventRepository = eventRepository;
    }

    public boolean canManageUsers(AppUser user) {
        return user != null && USER_MANAGEMENT_ROLES.contains(user.getRole());
    }

    /** Editors may create events; students may not, even via direct HTTP calls. */
    public boolean canCreateEvents(AppUser user) {
        return user != null && EVENT_EDITOR_ROLES.contains(user.getRole());
    }

    public boolean canEditEvent(AppUser user, SchoolEvent event) {
        if (user == null || event == null) {
            return false;
        }
        if (user.getRole() == UserRole.ADMIN || user.getRole() == UserRole.SUPER_ADMIN) {
            return true;
        }
        return (user.getRole() == UserRole.ORGANIZER || user.getRole() == UserRole.EDITOR)
                && user.getId().equals(event.getOrganizerId());
    }

    public boolean canViewEvent(AppUser user, SchoolEvent event) {
        if (user == null || event == null) {
            return false;
        }
        return canEditEvent(user, event) || switch (event.getStatus()) {
            case PUBLISHED, CANCELLED, REJECTED -> true;
            default -> false;
        };
    }

    public SchoolEvent requireViewableEvent(AppUser user, UUID eventId) {
        SchoolEvent event = requireLiveEvent(eventId);
        if (!canViewEvent(user, event)) {
            throw new AccessDeniedAppException("You are not allowed to view this event.");
        }
        return event;
    }

    public boolean canViewAudit(AppUser user) {
        return user != null && AUDIT_READ_ROLES.contains(user.getRole());
    }

    public boolean canHardDelete(AppUser user) {
        return user != null && (user.getRole() == UserRole.ADMIN || user.getRole() == UserRole.SUPER_ADMIN);
    }

    /** Guarantees a live, non-deleted event and admin-or-owner access for mutations. */
    public SchoolEvent requireEditableEvent(AppUser user, UUID eventId) {
        SchoolEvent event = requireLiveEvent(eventId);
        if (!canEditEvent(user, event)) {
            throw new AccessDeniedAppException("You are not allowed to modify this event.");
        }
        return event;
    }

    public SchoolEvent requireLiveEvent(UUID eventId) {
        SchoolEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new NotFoundException("Event not found."));
        if (event.getDeletedAt() != null) {
            throw new NotFoundException("Event not found.");
        }
        return event;
    }

    public AppUser requireSignedIn(AppUser user) {
        if (user == null) {
            throw new AccessDeniedAppException("Login is required.");
        }
        return user;
    }

    public void requireAdmin(AppUser user, String message) {
        if (!canManageUsers(user)) {
            throw new AccessDeniedAppException(message);
        }
    }

    public void requireCreateEvents(AppUser user) {
        if (!canCreateEvents(user)) {
            throw new AccessDeniedAppException("Only organizers can create events.");
        }
    }

    /** Rejects an anonymous caller with a uniform message. */
    public AppUser requireAuthenticated(AppUser user) {
        if (user == null) {
            throw new BadRequestException("Login is required.");
        }
        return user;
    }
}
