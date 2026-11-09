package com.hades.events.services;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.models.AppUser;
import com.hades.events.models.AuditLog;
import com.hades.events.repositories.AuditRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Append-only audit trail (task 02). Records actor, time, action, and old/new values.
 * History survives edits because the log is never updated or deleted.
 */
@Service
public class AuditService {
    private final AuditRepository auditRepository;
    private final AccessPolicy accessPolicy;

    public AuditService(AuditRepository auditRepository, AccessPolicy accessPolicy) {
        this.auditRepository = auditRepository;
        this.accessPolicy = accessPolicy;
    }

    public AuditLog record(UUID actorId, String actorName, String action, String entityType,
                           UUID entityId, String details) {
        AuditLog entry = new AuditLog();
        entry.setActorId(actorId);
        entry.setActorName(actorName == null || actorName.isBlank() ? "system" : actorName);
        entry.setAction(action);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDetails(details);
        return auditRepository.append(entry);
    }

    /** History readable only by auditors (admins) - negative access denied otherwise. */
    public List<AuditLog> forAdmin(UUID actorId, Instant from, Instant to, String entityType, AppUser requester) {
        if (!accessPolicy.canViewAudit(requester)) {
            throw new AccessDeniedAppException("Only administrators can read the audit history.");
        }
        return auditRepository.find(actorId, from, to, entityType, 200);
    }

    public List<AuditLog> historyForEntity(AppUser requester, String entityType, UUID entityId) {
        if (!accessPolicy.canViewAudit(requester)) {
            throw new AccessDeniedAppException("Only administrators can read the audit history.");
        }
        return auditRepository.findByEntity(entityType, entityId, 50);
    }
}
