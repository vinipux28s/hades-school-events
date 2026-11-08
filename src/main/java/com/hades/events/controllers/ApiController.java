package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.NotificationMessage;
import com.hades.events.services.EventService;
import com.hades.events.services.NotificationService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.UserService;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final UserService userService;
    private final EventService eventService;
    private final RegistrationService registrationService;
    private final NotificationService notificationService;

    public ApiController(
            UserService userService,
            EventService eventService,
            RegistrationService registrationService,
            NotificationService notificationService) {
        this.userService = userService;
        this.eventService = eventService;
        this.registrationService = registrationService;
        this.notificationService = notificationService;
    }

    @GetMapping("/users")
    public List<AppUser> users() {
        return userService.allUsers();
    }

    @GetMapping("/events")
    public List<EventService.EventView> events() {
        return eventService.listViews();
    }

    @GetMapping("/events/{id}/registrations")
    public List<RegistrationService.RegistrationView> eventRegistrations(@PathVariable UUID id) {
        return registrationService.forEventView(id);
    }

    @GetMapping("/users/{id}/registrations")
    public List<RegistrationService.RegistrationView> userRegistrations(@PathVariable UUID id) {
        return registrationService.forUserView(id);
    }

    @GetMapping("/users/{id}/notifications")
    public List<NotificationMessage> userNotifications(@PathVariable UUID id) {
        return notificationService.forUser(id);
    }

    @GetMapping("/order")
    public List<AppUser> orderUsers(){
        return userService.orderUsers();
    }
}
