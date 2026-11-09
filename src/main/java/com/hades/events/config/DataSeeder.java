package com.hades.events.config;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.services.EventService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.UserService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class DataSeeder {
    @Bean
    CommandLineRunner seedPrototypeData(
            UserService userService,
            EventService eventService,
            RegistrationService registrationService) {
        return args -> {
            AppUser admin = userService.createSeedUser("Hades Admin", "admin@hades.local", UserRole.ADMIN);
            AppUser organizer = userService.createSeedUser("Mira Organizer", "mira@school.local", UserRole.ORGANIZER);
            userService.createSeedUser("Eva Editor", "editor@school.local", UserRole.EDITOR);
            AppUser regular = userService.createSeedUser("Uma User", "user@student.local", UserRole.USER);
            AppUser alex = userService.createSeedUser("Alex Student", "alex@student.local", UserRole.STUDENT);
            AppUser bo = userService.createSeedUser("Bo Student", "bo@student.local", UserRole.STUDENT);
            AppUser chris = userService.createSeedUser("Chris Student", "chris@student.local", UserRole.STUDENT);
            AppUser dana = userService.createSeedUser("Dana Student", "dana@student.local", UserRole.STUDENT);
            AppUser eli = userService.createSeedUser("Eli Student", "eli@student.local", UserRole.STUDENT);

            EventForm robotics = new EventForm();
            robotics.setOrganizerId(organizer.getId());
            robotics.setTitle("Robotics Open Lab");
            robotics.setDescription("Build and test small autonomous robots with the school engineering club.");
            robotics.setCategory("STEM");
            robotics.setLocation("Innovation Lab");
            robotics.setCapacity(2);
            robotics.setTicketPrice(new BigDecimal("10.00"));
            robotics.setStartsAt(LocalDateTime.now().plusDays(5).withHour(15).withMinute(0).withSecond(0).withNano(0));
            robotics.setEndsAt(robotics.getStartsAt().plusHours(2));
            robotics.setPublished(true);
            var roboticsEvent = seedEvent(eventService, robotics);

            EventForm debate = new EventForm();
            debate.setOrganizerId(admin.getId());
            debate.setTitle("Student Debate Night");
            debate.setDescription("A moderated debate evening with sign-ups, attendance tracking, and updates.");
            debate.setCategory("Community");
            debate.setLocation("Auditorium");
            debate.setCapacity(30);
            debate.setTicketPrice(new BigDecimal("5.00"));
            debate.setStartsAt(LocalDateTime.now().plusDays(9).withHour(17).withMinute(30).withSecond(0).withNano(0));
            debate.setEndsAt(debate.getStartsAt().plusHours(2));
            debate.setPublished(true);
            var debateEvent = seedEvent(eventService, debate);

            EventForm draft = new EventForm();
            draft.setOrganizerId(organizer.getId());
            draft.setTitle("Chess Blitz Draft");
            draft.setDescription("Organizer draft kept hidden from student registration until published.");
            draft.setCategory("Clubs");
            draft.setLocation("Room 204");
            draft.setCapacity(12);
            draft.setPublished(false);
            seedEvent(eventService, draft);

            YearMonth currentMonth = YearMonth.now();

            EventForm currentReportEvent = reportEvent(
                    organizer,
                    "Report Demo - Current Month Fair",
                    "Community",
                    "Main Hall",
                    new BigDecimal("12.50"),
                    currentMonth.atDay(15).atTime(16, 0));
            var currentDemo = seedEvent(eventService, currentReportEvent);

            EventForm sixMonthReportEvent = reportEvent(
                    organizer,
                    "Report Demo - Three Months Back Workshop",
                    "STEM",
                    "Innovation Lab",
                    new BigDecimal("8.00"),
                    currentMonth.minusMonths(3).atDay(10).atTime(14, 30));
            sixMonthReportEvent.setCapacity(2);
            var sixMonthDemo = seedEvent(eventService, sixMonthReportEvent);

            EventForm twelveMonthReportEvent = reportEvent(
                    admin,
                    "Report Demo - Ten Months Back Showcase",
                    "Arts",
                    "Auditorium",
                    new BigDecimal("6.00"),
                    currentMonth.minusMonths(10).atDay(20).atTime(18, 0));
            var twelveMonthDemo = seedEvent(eventService, twelveMonthReportEvent);

            registerIfNeeded(registrationService, roboticsEvent, alex, bo, chris);
            registerIfNeeded(registrationService, debateEvent, alex, dana, regular);
            registerIfNeeded(registrationService, currentDemo, alex, bo, dana, eli);
            registerIfNeeded(registrationService, sixMonthDemo, alex, bo, chris);
            registerIfNeeded(registrationService, twelveMonthDemo, eli);
        };
    }

    private static SchoolEvent seedEvent(EventService eventService, EventForm form) {
        return eventService.getAll().stream()
                .filter(event -> event.getTitle().equals(form.getTitle()))
                .findFirst()
                .orElseGet(() -> eventService.create(form));
    }

    private static EventForm reportEvent(
            AppUser organizer,
            String title,
            String category,
            String location,
            BigDecimal ticketPrice,
            LocalDateTime startsAt) {
        EventForm form = new EventForm();
        form.setOrganizerId(organizer.getId());
        form.setTitle(title);
        form.setDescription("Seeded data for testing the reports module.");
        form.setCategory(category);
        form.setLocation(location);
        form.setCapacity(20);
        form.setTicketPrice(ticketPrice);
        form.setStartsAt(startsAt);
        form.setEndsAt(startsAt.plusHours(2));
        form.setPublished(true);
        return form;
    }

    private static void registerIfNeeded(
            RegistrationService registrationService,
            SchoolEvent event,
            AppUser... users) {
        for (AppUser user : users) {
            try {
                registrationService.register(event.getId(), user.getId());
            } catch (IllegalStateException ignored) {
                // Seed data is idempotent; existing active registrations are fine.
            }
        }
    }
}
