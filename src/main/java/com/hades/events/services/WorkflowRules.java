package com.hades.events.services;

import com.hades.events.exceptions.InvalidTransitionException;
import com.hades.events.models.EventStatus;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Configurable status transition state machine (task 09). */
public final class WorkflowRules {
    private WorkflowRules() {
    }

    /** Allowed transitions between statuses; anything not listed is invalid. */
    public static final Map<EventStatus, Set<EventStatus>> ALLOWED = Map.of(
            EventStatus.DRAFT, Set.of(EventStatus.REVIEW, EventStatus.PUBLISHED, EventStatus.CANCELLED),
            EventStatus.REVIEW, Set.of(EventStatus.PUBLISHED, EventStatus.REJECTED, EventStatus.DRAFT),
            EventStatus.PUBLISHED, Set.of(EventStatus.CANCELLED),
            EventStatus.REJECTED, Set.of(EventStatus.DRAFT, EventStatus.CANCELLED),
            EventStatus.CANCELLED, Set.of());

    /**
     * Leaving REVIEW towards PUBLISHED / REJECTED is an approval decision and
     * restricted to administrators. Editors may pull their draft out of review.
     */
    public static void assertTransitionPossible(
            EventStatus from, EventStatus target, boolean actorIsAdmin, UUID eventId) {
        Set<EventStatus> reachable = ALLOWED.get(from);
        if (reachable == null || !reachable.contains(target)) {
            throw new InvalidTransitionException(
                    "Invalid workflow transition: an event cannot move from " + from + " to " + target + ".");
        }
        if (from == EventStatus.REVIEW && (target == EventStatus.PUBLISHED || target == EventStatus.REJECTED)
                && !actorIsAdmin) {
            throw new InvalidTransitionException(
                    "Only administrators can approve or reject an event that is under review.");
        }
        if (target == EventStatus.REJECTED && !actorIsAdmin) {
            throw new InvalidTransitionException("Only administrators can reject an event.");
        }
    }
}
