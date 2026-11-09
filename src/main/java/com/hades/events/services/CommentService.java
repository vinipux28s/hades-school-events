package com.hades.events.services;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.models.AppUser;
import com.hades.events.models.EventComment;
import com.hades.events.repositories.CommentRepository;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Threaded comments with author editing and moderator deletion (task 12). */
@Service
public class CommentService {
    private final CommentRepository commentRepository;
    private final AccessPolicy accessPolicy;
    private final AuditService auditService;

    public CommentService(CommentRepository commentRepository, AccessPolicy accessPolicy, AuditService auditService) {
        this.commentRepository = commentRepository;
        this.accessPolicy = accessPolicy;
        this.auditService = auditService;
    }

    public PagedComments list(UUID eventId, int page, int size) {
        accessPolicy.requireLiveEvent(eventId);
        List<EventComment> all = commentRepository.findByEventId(eventId).stream()
                .filter(comment -> !comment.isDeleted())
                .toList();
        int safeSize = Math.min(Math.max(size, 1), 50);
        List<EventComment> roots = all.stream().filter(comment -> comment.getParentId() == null).toList();
        int totalPages = Math.max(1, (int) Math.ceil(roots.size() / (double) safeSize));
        int safePage = Math.min(Math.max(page, 0), totalPages - 1);
        int from = safePage * safeSize;
        int to = Math.min(from + safeSize, roots.size());
        List<EventComment> visibleRoots = roots.subList(from, to);
        Set<UUID> visibleRootIds = visibleRoots.stream()
            .map(EventComment::getId)
            .collect(Collectors.toSet());
        List<EventComment> replies = all.stream()
            .filter(comment -> comment.getParentId() != null && visibleRootIds.contains(comment.getParentId()))
            .toList();
        return new PagedComments(visibleRoots, replies, roots.size(), safePage, safeSize, totalPages);
    }

    @Transactional
    public EventComment add(AppUser actor, UUID eventId, String body, UUID parentId) {
        accessPolicy.requireViewableEvent(actor, eventId);
        accessPolicy.requireAuthenticated(actor);
        String cleaned = body == null ? "" : body.strip();
        if (cleaned.isEmpty()) {
            throw new BadRequestException("Comment body is required.");
        }
        if (cleaned.length() > 2000) {
            throw new BadRequestException("Comment must be at most 2000 characters.");
        }
        UUID threadParent = null;
        if (parentId != null) {
            EventComment parent = commentRepository.findById(parentId)
                    .orElseThrow(() -> new NotFoundException("Parent comment not found."));
            if (parent.isDeleted() || !parent.getEventId().equals(eventId)) {
                throw new BadRequestException("Parent comment does not belong to this event.");
            }
            threadParent = parent.getParentId() == null ? parentId : parent.getParentId();
        }
        EventComment comment = new EventComment();
        comment.setEventId(eventId);
        comment.setAuthorId(actor.getId());
        comment.setParentId(threadParent);
        comment.setBody(cleaned);
        return commentRepository.save(comment);
    }

    @Transactional
    public EventComment edit(AppUser actor, UUID commentId, String body) {
        EventComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new NotFoundException("Comment not found."));
        if (comment.isDeleted()) {
            throw new NotFoundException("Comment not found.");
        }
        if (!comment.getAuthorId().equals(actor.getId())) {
            throw new AccessDeniedAppException("Only the author can edit a comment.");
        }
        String cleaned = body == null ? "" : body.strip();
        if (cleaned.isEmpty()) {
            throw new BadRequestException("Comment body is required.");
        }
        comment.setBody(cleaned);
        comment.setEditedAt(Instant.now());
        auditService.record(actor.getId(), actor.getDisplayName(), "UPDATE", "Comment", commentId,
                "body edited for event " + comment.getEventId());
        return commentRepository.save(comment);
    }

    @Transactional
    public void delete(AppUser actor, UUID commentId) {
        EventComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new NotFoundException("Comment not found."));
        boolean author = comment.getAuthorId().equals(actor.getId());
        boolean moderator = accessPolicy.canManageUsers(actor);
        if (!author && !moderator) {
            throw new AccessDeniedAppException("Only the author or a moderator can delete a comment.");
        }
        comment.setDeleted(true);
        comment.setEditedAt(Instant.now());
        commentRepository.save(comment);
        auditService.record(actor.getId(), actor.getDisplayName(),
                moderator && !author ? "MODERATE_DELETE" : "DELETE", "Comment", commentId,
                "comment deleted on event " + comment.getEventId());
    }

    public int countForEvent(UUID eventId) {
        return commentRepository.countByEventId(eventId);
    }

    public record PagedComments(
            List<EventComment> comments,
            List<EventComment> replies,
            int totalItems,
            int page,
            int size,
            int totalPages) {
        public boolean hasNext() {
            return page + 1 < totalPages;
        }

        public boolean hasPrevious() {
            return page > 0;
        }
    }
}
