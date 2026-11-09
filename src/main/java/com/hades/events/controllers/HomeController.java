package com.hades.events.controllers;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.NotificationMessage;
import com.hades.events.models.SchoolEvent;
import com.hades.events.services.AccessPolicy;
import com.hades.events.services.EventService;
import com.hades.events.services.NotificationService;
import com.hades.events.services.OnlineMeetingService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.UserService;
import jakarta.servlet.http.HttpSession;

import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class HomeController {
    private final UserService userService;
    private final EventService eventService;
    private final RegistrationService registrationService;
    private final NotificationService notificationService;
    private final OnlineMeetingService onlineMeetingService;
    private final com.hades.events.services.CommentService commentService;
    private final com.hades.events.services.AttachmentService attachmentService;
    private final com.hades.events.services.FavoritesService favoritesService;
    private final CurrentUser currentUser;
    private final AccessPolicy accessPolicy;
    private final com.hades.events.services.PreferencesService preferencesService;

    public HomeController(
            UserService userService,
            EventService eventService,
            RegistrationService registrationService,
            NotificationService notificationService,
            OnlineMeetingService onlineMeetingService,
            com.hades.events.services.CommentService commentService,
            com.hades.events.services.AttachmentService attachmentService,
            com.hades.events.services.FavoritesService favoritesService,
            CurrentUser currentUser,
            AccessPolicy accessPolicy,
            com.hades.events.services.PreferencesService preferencesService) {
        this.userService = userService;
        this.eventService = eventService;
        this.registrationService = registrationService;
        this.notificationService = notificationService;
        this.onlineMeetingService = onlineMeetingService;
        this.commentService = commentService;
        this.attachmentService = attachmentService;
        this.favoritesService = favoritesService;
        this.currentUser = currentUser;
        this.accessPolicy = accessPolicy;
        this.preferencesService = preferencesService;
    }

    @GetMapping("/")
    public String index(HttpSession session, Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        addSharedModel(model, user);
        model.addAttribute("eventViews", eventService.listViews().stream()
            .filter(view -> accessPolicy.canViewEvent(user, view.event()))
            .toList());
        model.addAttribute("registrations", registrationService.forUserView(user.getId()));
        List<NotificationMessage> notifications = notificationService.forUser(user.getId());
        model.addAttribute("notifications", notifications);
        model.addAttribute("unreadNotificationCount", notifications.stream().filter(item -> !item.isRead()).count());
        return "index";
    }

    @PostMapping("/notifications/{id}/read")
    public String markNotificationRead(@PathVariable UUID id, HttpSession session) {
        currentUser.get(session).ifPresent(user -> notificationService.markRead(id, user.getId()));
        return "redirect:/";
    }

    @GetMapping("/events/{id}")
    public String eventDetails(
            @PathVariable UUID id,
            @RequestParam(name = "commentsPage", defaultValue = "0") int commentsPage,
            HttpSession session,
            Model model) {
        AppUser user = currentUser.get(session).orElse(null);
        if (user == null) {
            return "redirect:/login";
        }
        addSharedModel(model, user);
        EventService.EventView view = eventService.view(id);
        accessPolicy.requireViewableEvent(user, id);
        model.addAttribute("view", view);
        model.addAttribute("canManageThisEvent", accessPolicy.canEditEvent(user, view.event()));
        model.addAttribute("registrations", registrationService.forEventView(id));
        model.addAttribute("meeting", onlineMeetingService.findForEvent(id).orElse(null));
        model.addAttribute("canCreateOnlineMeeting", userService.isAdmin(user));
        model.addAttribute("comments", commentService.list(
            id, commentsPage, preferencesService.forUser(user).getPageSize()));
        try {
            model.addAttribute("attachments", attachmentService.forEvent(id, user));
        } catch (RuntimeException exception) {
            model.addAttribute("attachments", List.of());
        }
        model.addAttribute("eventFavorite", favoritesService.isFavorite(user, id));
        model.addAttribute("collections", favoritesService.collectionsOf(user));
        EventForm editForm = new EventForm();
        editForm.setOrganizerId(view.event().getOrganizerId());
        editForm.setTitle(view.event().getTitle());
        editForm.setDescription(view.event().getDescription());
        editForm.setCategory(view.event().getCategory());
        editForm.setLocation(view.event().getLocation());
        editForm.setCapacity(view.event().getCapacity());
        editForm.setTicketPrice(view.event().getTicketPrice());
        editForm.setStartsAt(view.event().getStartsAt());
        editForm.setEndsAt(view.event().getEndsAt());
        model.addAttribute("editForm", editForm);
        return "event";
    }

    private void addSharedModel(Model model, AppUser currentUser) {
        List<AppUser> managers = userService.eventManagers();
        EventForm form = new EventForm();
        form.setOrganizerId(currentUser.getId());
        model.addAttribute("users", userService.allUsers());
        model.addAttribute("students", userService.students());
        model.addAttribute("managers", managers);
        model.addAttribute("currentUser", currentUser);
        model.addAttribute("canManageUsers", userService.isAdmin(currentUser));
        model.addAttribute("canManageEvents", currentUser.getRole().name().equals("EDITOR")
                || currentUser.getRole().name().equals("ORGANIZER")
                || currentUser.getRole().name().equals("SUPER_ADMIN")
                || currentUser.getRole().name().equals("ADMIN"));
        model.addAttribute("eventForm", form);
    }
}
