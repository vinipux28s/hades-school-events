package com.hades.events.services;

import com.hades.events.models.NotificationMessage;
import com.hades.events.models.NotificationType;
import com.hades.events.repositories.NotificationRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {
    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public NotificationMessage notify(UUID userId, UUID eventId, NotificationType type, String title, String body) {
        NotificationMessage message = new NotificationMessage();
        message.setUserId(userId);
        message.setEventId(eventId);
        message.setType(type);
        message.setTitle(title);
        message.setBody(body);
        return notificationRepository.save(message);
    }

    public List<NotificationMessage> forUser(UUID userId) {
        return notificationRepository.findByUserId(userId);
    }

    public List<NotificationMessage> all() {
        return notificationRepository.findAll();
    }

    public boolean markRead(UUID notificationId, UUID userId) {
        return notificationRepository.markRead(notificationId, userId) > 0;
    }
}
