package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.EventSearchRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Advanced event search (task 03) with rights-aware visibility:
 * students see published events only; organizers also see their own drafts;
 * admins see everything.
 */
@Service
public class EventSearchService {
    private final EventSearchRepository searchRepository;

    public EventSearchService(EventSearchRepository searchRepository) {
        this.searchRepository = searchRepository;
    }

    public EventSearchRepository.SearchPage search(
            AppUser viewer,
            String query,
            String category,
            String status,
            UUID organizerId,
            LocalDateTime from,
            LocalDateTime to,
            String sort,
            String direction,
            Integer page,
            Integer size,
            Integer preferredSize) {
        boolean canSeeAll = viewer != null
                && (viewer.getRole() == UserRole.ADMIN || viewer.getRole() == UserRole.SUPER_ADMIN);
        UUID effectiveOrganizer = organizerId;
        if (!canSeeAll && viewer != null
                && (viewer.getRole() == UserRole.ORGANIZER || viewer.getRole() == UserRole.EDITOR)) {
            effectiveOrganizer = null; // drafts of others are filtered after the query
        }
        int pageSize = size != null && size > 0 ? size : (preferredSize != null ? preferredSize : 10);
        EventSearchRepository.SearchPage raw = searchRepository.search(
                query, category, status, effectiveOrganizer, from, to, sort, direction,
                page == null ? 0 : page, pageSize);
        if (canSeeAll) {
            return raw;
        }
        List<SchoolEvent> visible = raw.items().stream()
                .filter(event -> event.getDeletedAt() == null)
                .filter(event -> switch (event.getStatus()) {
                    case PUBLISHED, CANCELLED, REJECTED -> true;
                    default -> viewer != null && viewer.getId().equals(event.getOrganizerId());
                })
                .toList();
        return new EventSearchRepository.SearchPage(visible, raw.totalItems(), raw.page(), raw.size(), raw.totalPages());
    }

    /** Rows for the export service; same filtering, no paging. */
    public List<SchoolEvent> allMatching(AppUser viewer, String query, String category, String status,
                                         LocalDateTime from, LocalDateTime to) {
        EventSearchRepository.SearchPage page = search(
                viewer, query, category, status, null, from, to, "starts_at", "asc", 0, 100,
                100);
        if (page.totalPages() <= 1) {
            return page.items();
        }
        List<SchoolEvent> all = new java.util.ArrayList<>(page.items());
        for (int hop = 1; hop < page.totalPages(); hop++) {
            all.addAll(search(viewer, query, category, status, null, from, to, "starts_at", "asc", hop, 100,
                    100).items());
        }
        return all;
    }
}
