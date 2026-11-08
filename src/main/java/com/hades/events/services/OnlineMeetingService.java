package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.OnlineMeeting;
import com.hades.events.repositories.OnlineMeetingRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class OnlineMeetingService {
    private final EventService eventService;
    private final OnlineMeetingRepository meetingRepository;
    private final UserService userService;

    public OnlineMeetingService(
            EventService eventService,
            OnlineMeetingRepository meetingRepository,
            UserService userService) {
        this.eventService = eventService;
        this.meetingRepository = meetingRepository;
        this.userService = userService;
    }

    public Optional<OnlineMeeting> findForEvent(UUID eventId) {
        return meetingRepository.findByEventId(eventId);
    }

    public OnlineMeeting create(AppUser actor, UUID eventId) {
        if (!userService.isAdmin(actor)) {
            throw new IllegalStateException("Only administrators can create online meetings.");
        }
        eventService.get(eventId);
        if (meetingRepository.findByEventId(eventId).isPresent()) {
            throw new IllegalStateException("An online meeting already exists for this event.");
        }

        String roomName = "hades-event-" + UUID.randomUUID().toString().replace("-", "");
        return meetingRepository.create(eventId, roomName, actor.getId());
    }
}
