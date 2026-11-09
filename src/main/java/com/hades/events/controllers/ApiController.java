package com.hades.events.controllers;

import com.hades.events.dto.AttachmentDto;
import com.hades.events.dto.CommentDto;
import com.hades.events.dto.EventDto;
import com.hades.events.dto.EventRequest;
import com.hades.events.dto.NotificationDto;
import com.hades.events.dto.RegistrationDto;
import com.hades.events.dto.UserDto;
import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.models.AppUser;
import com.hades.events.models.EventStatus;
import com.hades.events.models.UserRole;
import com.hades.events.services.AccessPolicy;
import com.hades.events.services.CommentService;
import com.hades.events.services.EventService;
import com.hades.events.services.NotificationService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Secured JSON API (task 16). Returns DTOs only, validates payloads with Bean
 * Validation, enforces ownership/roles per request, and maps errors via
 * ProblemDetail (task 17). Session authentication stays as on the MVC side.
 */
@RestController
@RequestMapping("/api")
public class ApiController {
    private final UserService userService;
    private final EventService eventService;
    private final RegistrationService registrationService;
    private final NotificationService notificationService;
    private final CurrentUser currentUser;
    private final AccessPolicy accessPolicy;
    private final CommentService commentService;

    public ApiController(
            UserService userService,
            EventService eventService,
            RegistrationService registrationService,
            NotificationService notificationService,
            CurrentUser currentUser,
            AccessPolicy accessPolicy,
            CommentService commentService) {
        this.userService = userService;
        this.eventService = eventService;
        this.registrationService = registrationService;
        this.notificationService = notificationService;
        this.currentUser = currentUser;
        this.accessPolicy = accessPolicy;
        this.commentService = commentService;
    }

    private AppUser requireSession(HttpSession session) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            throw new com.hades.events.exceptions.UnauthorizedException("Login is required.");
        }
        return user;
    }

    @GetMapping("/me")
    public UserDto me(HttpSession session) {
        return UserDto.from(requireSession(session));
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserDto>> users(HttpSession session) {
        AppUser user = requireSession(session);
        if (!accessPolicy.canManageUsers(user)) {
            throw new AccessDeniedAppException("Only administrators can list users.");
        }
        return ResponseEntity.ok(userService.allUsers().stream().map(UserDto::from).toList());
    }

    @GetMapping("/order")
    public List<UserDto> orderPageUsers(HttpSession session) {
        requireSession(session);
        return userService.orderUsers().stream().map(UserDto::from).toList();
    }

    @GetMapping("/events")
    public ResponseEntity<List<EventDto>> events(HttpSession session) {
        AppUser user = requireSession(session);
        return ResponseEntity.ok(eventService.listViews().stream().map(EventDto::from).toList());
    }

    @GetMapping("/events/{id}")
    public EventDto event(@PathVariable UUID id, HttpSession session) {
        requireSession(session);
        return EventDto.from(eventService.view(id));
    }

    /** Validated event creation (201) with role enforcement and 400/403 via ProblemDetail. */
    @PostMapping("/events")
    public ResponseEntity<EventDto> createEvent(@Valid @RequestBody EventRequest request, HttpSession session) {
        AppUser user = requireSession(session);
        accessPolicy.requireCreateEvents(user);
        var form = request.toForm();
        form.setOrganizerId(user.getId());
        return ResponseEntity.status(201).body(EventDto.from(eventService.view(eventService.create(form, user).getId())));
    }

    @PostMapping("/events/{id}/transition")
    public EventDto transitionEvent(
            @PathVariable UUID id,
            @RequestParam String target,
            HttpSession session) {
        AppUser user = requireSession(session);
        EventStatus targetStatus;
        try {
            targetStatus = EventStatus.valueOf(target.strip().toUpperCase());
        } catch (RuntimeException failure) {
            throw new BadRequestException("Unknown workflow target: " + target);
        }
        return EventDto.from(eventService.view(eventService.transition(user, id, targetStatus, null).getId()));
    }

    @DeleteMapping("/events/{id}")
    public ResponseEntity<Void> deleteEvent(@PathVariable UUID id, HttpSession session) {
        AppUser user = requireSession(session);
        eventService.softDelete(user, id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/events/{id}/registrations")
    public List<RegistrationDto> eventRegistrations(@PathVariable UUID id, HttpSession session) {
        requireSession(session);
        return registrationService.forEventView(id).stream()
                .map(view -> RegistrationDto.from(view.registration()))
                .toList();
    }

    @GetMapping("/users/{id}/registrations")
    public ResponseEntity<List<RegistrationDto>> userRegistrations(@PathVariable UUID id, HttpSession session) {
        AppUser user = requireSession(session);
        if (!accessPolicy.canManageUsers(user) && !user.getId().equals(id)) {
            throw new AccessDeniedAppException("Students can only read their own registrations.");
        }
        return ResponseEntity.ok(registrationService.forUserView(id).stream()
                .map(view -> RegistrationDto.from(view.registration()))
                .toList());
    }

    /** A user reads only their own notifications (task 04). */
    @GetMapping("/users/{id}/notifications")
    public ResponseEntity<List<NotificationDto>> userNotifications(@PathVariable UUID id, HttpSession session) {
        AppUser user = requireSession(session);
        if (!accessPolicy.canManageUsers(user) && !user.getId().equals(id)) {
            throw new AccessDeniedAppException("Notifications belong to their owner only.");
        }
        return ResponseEntity.ok(notificationService.forUser(id).stream()
                .map(NotificationDto::from)
                .toList());
    }

    @PostMapping("/notifications/{id}/read")
    public ResponseEntity<Void> markNotificationRead(@PathVariable UUID id, HttpSession session) {
        AppUser user = requireSession(session);
        if (!notificationService.markRead(id, user.getId())) {
            throw new AccessDeniedAppException("Notifications belong to their owner only.");
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users/{id}/comments")
    public ResponseEntity<List<CommentDto>> eventComments(@PathVariable UUID id, HttpSession session) {
        requireSession(session);
        return ResponseEntity.ok(commentService.list(id, 0, 50).comments().stream()
                .map(CommentDto::from)
                .toList());
    }
}
