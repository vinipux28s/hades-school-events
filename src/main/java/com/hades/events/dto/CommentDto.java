package com.hades.events.dto;

import com.hades.events.models.Attachment;
import com.hades.events.models.EventComment;
import java.time.Instant;
import java.util.UUID;

public record CommentDto(UUID id, UUID eventId, UUID authorId, String authorName, UUID parentId,
                         String body, Instant createdAt, Instant editedAt, boolean deleted) {
    public static CommentDto from(EventComment comment) {
        return new CommentDto(comment.getId(), comment.getEventId(), comment.getAuthorId(), comment.getAuthorName(),
                comment.getParentId(), comment.getBody(), comment.getCreatedAt(), comment.getEditedAt(),
                comment.isDeleted());
    }
}
