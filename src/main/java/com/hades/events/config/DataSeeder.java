package com.hades.events.config;

import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.UserRole;
import com.hades.events.services.EventService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.UserService;
import java.time.LocalDateTime;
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
            AppUser admin = userService.createSeedUser("Hades Admin", "admin@hades.local", UserRole.SUPER_ADMIN);
            AppUser organizer = userService.createSeedUser("Mira Organizer", "mira@school.local", UserRole.ORGANIZER);
            AppUser alex = userService.createSeedUser("Alex Student", "alex@student.local", UserRole.STUDENT);
            AppUser bo = userService.createSeedUser("Bo Student", "bo@student.local", UserRole.STUDENT);
            AppUser chris = userService.createSeedUser("Chris Student", "chris@student.local", UserRole.STUDENT);

            if (!eventService.listViews().isEmpty()) {
                return;
            }

            EventForm robotics = new EventForm();
            robotics.setOrganizerId(organizer.getId());
            robotics.setTitle("Robotics Open Lab");
            robotics.setDescription("Build and test small autonomous robots with the school engineering club.");
            robotics.setCategory("STEM");
            robotics.setLocation("Innovation Lab");
            robotics.setCapacity(2);
            robotics.setStartsAt(LocalDateTime.now().plusDays(5).withHour(15).withMinute(0).withSecond(0).withNano(0));
            robotics.setEndsAt(robotics.getStartsAt().plusHours(2));
            robotics.setPublished(true);
            var roboticsEvent = eventService.create(robotics);

            EventForm debate = new EventForm();
            debate.setOrganizerId(admin.getId());
            debate.setTitle("Student Debate Night");
            debate.setDescription("A moderated debate evening with sign-ups, attendance tracking, and updates.");
            debate.setCategory("Community");
            debate.setLocation("Auditorium");
            debate.setCapacity(30);
            debate.setStartsAt(LocalDateTime.now().plusDays(9).withHour(17).withMinute(30).withSecond(0).withNano(0));
            debate.setEndsAt(debate.getStartsAt().plusHours(2));
            debate.setPublished(true);
            eventService.create(debate);

            EventForm draft = new EventForm();
            draft.setOrganizerId(organizer.getId());
            draft.setTitle("Chess Blitz Draft");
            draft.setDescription("Organizer draft kept hidden from student registration until published.");
            draft.setCategory("Clubs");
            draft.setLocation("Room 204");
            draft.setCapacity(12);
            draft.setPublished(false);
            eventService.create(draft);

            registrationService.register(roboticsEvent.getId(), alex.getId());
            registrationService.register(roboticsEvent.getId(), bo.getId());
            registrationService.register(roboticsEvent.getId(), chris.getId());
        };
    }
}
