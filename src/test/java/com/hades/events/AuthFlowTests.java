package com.hades.events;

import static org.hamcrest.Matchers.containsString;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import com.hades.events.models.UserRole;
import com.hades.events.models.EventForm;
import com.hades.events.services.EventService;
import com.hades.events.services.OnlineMeetingService;
import com.hades.events.services.NotificationService;
import com.hades.events.models.NotificationType;
import com.hades.events.services.UserService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.UUID;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:auth-flow;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE",
        "spring.sql.init.mode=always"
})
@AutoConfigureMockMvc
class AuthFlowTests {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserService userService;

    @Autowired
    private EventService eventService;

    @Autowired
    private OnlineMeetingService onlineMeetingService;

    @Autowired
    private NotificationService notificationService;

    @Test
    void registerSignsUserIn() throws Exception {
        MvcResult result = mockMvc.perform(post("/register")
                        .param("displayName", "Taylor Student")
                        .param("email", "taylor@student.local")
                        .param("password", "secret1")
                        .param("confirmPassword", "secret1"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/"))
                .andReturn();

        mockMvc.perform(get("/").session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Taylor Student")));
    }

    @Test
    void loginRejectsBadPassword() throws Exception {
        mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "wrong-password"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/login"));
    }

    @Test
    void notificationsCanBeMarkedReadOnlyByTheirOwner() {
        var owner = userService.authenticate("admin@hades.local", "password");
        var otherUser = userService.authenticate("alex@student.local", "password");
        var event = eventService.getAll().get(0);
        var notification = notificationService.notify(owner.getId(), event.getId(),
                NotificationType.EVENT_PUBLISHED, "Read test", "Ownership check");

        assertThat(notificationService.markRead(notification.getId(), otherUser.getId())).isFalse();
        assertThat(notificationService.forUser(owner.getId()).stream()
                .filter(item -> item.getId().equals(notification.getId()))
                .findFirst().orElseThrow().isRead()).isFalse();

        assertThat(notificationService.markRead(notification.getId(), owner.getId())).isTrue();
        assertThat(notificationService.forUser(owner.getId()).stream()
                .filter(item -> item.getId().equals(notification.getId()))
                .findFirst().orElseThrow().isRead()).isTrue();
    }

    @Test
    void orderPageRendersUsersAndRegistrationTimes() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        mockMvc.perform(get("/order").session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Alex Student")))
                .andExpect(content().string(containsString("Registration time")))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("${user."))));
    }

    @Test
    void reportsPageRendersMonthlyEventCountsAndCollectedMoney() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        String eventMonth = YearMonth.from(LocalDate.now().plusDays(5)).toString();

        mockMvc.perform(get("/reports")
                        .param("month", eventMonth)
                        .param("months", "1")
                        .session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Robotics Open Lab")))
                .andExpect(content().string(containsString("20.00 BGN")));
    }

    @Test
    void reportsPdfDownloadsForSelectedMonth() throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        String eventMonth = YearMonth.from(LocalDate.now().plusDays(5)).toString();

        MvcResult pdf = mockMvc.perform(get("/reports.pdf")
                        .param("month", eventMonth)
                        .param("months", "1")
                        .session((MockHttpSession) result.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("report-" + eventMonth + ".pdf")))
                .andReturn();

        assertThat(pdf.getResponse().getContentAsByteArray()).startsWith(new byte[] {'%', 'P', 'D', 'F'});
    }

    @Test
    void adminCreatesUpdatesAndDeactivatesManagedUsers() throws Exception {
        MvcResult login = mockMvc.perform(post("/login")
                        .param("email", "admin@hades.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "vet-" + suffix + "@clinic.local";
        String updatedEmail = "reception-" + suffix + "@clinic.local";

        mockMvc.perform(post("/users")
                        .param("displayName", "Dr Vet")
                        .param("email", email)
                        .param("phone", "+359111222")
                        .param("password", "secret1")
                        .param("role", "VET")
                        .session(session))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/users"));

        var user = userService.allUsers().stream()
                .filter(item -> item.getEmail().equals(email))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(post("/users/" + user.getId())
                        .param("displayName", "Reception Lead")
                        .param("email", updatedEmail)
                        .param("phone", "+359333444")
                        .param("role", "RECEPTION")
                        .session(session))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/users"));

        var updated = userService.get(user.getId());
        assertThat(updated.getDisplayName()).isEqualTo("Reception Lead");
        assertThat(updated.getEmail()).isEqualTo(updatedEmail);
        assertThat(updated.getPhone()).isEqualTo("+359333444");
        assertThat(updated.getRole()).isEqualTo(UserRole.RECEPTION);

        mockMvc.perform(post("/users/" + user.getId() + "/deactivate").session(session))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/users"));

        assertThat(userService.get(user.getId()).isActive()).isFalse();

        mockMvc.perform(post("/login")
                        .param("email", updatedEmail)
                        .param("password", "secret1"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/login"));
    }

    @Test
    void nonAdminCannotOpenUserManagement() throws Exception {
        MvcResult login = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        mockMvc.perform(get("/users").session((MockHttpSession) login.getRequest().getSession()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/"));
    }

    @Test
    void adminSearchesSortsAndPagesManagedUsers() throws Exception {
        MvcResult login = mockMvc.perform(post("/login")
                        .param("email", "admin@hades.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession();
        var admin = userService.authenticate("admin@hades.local", "password");
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String lowEmail = "aa-vet-" + suffix + "@clinic.local";
        String highEmail = "zz-vet-" + suffix + "@clinic.local";

        userService.createManagedUser(admin, "Alpha Vet " + suffix, lowEmail, "+359100", "secret1", UserRole.VET);
        userService.createManagedUser(admin, "Zulu Vet " + suffix, highEmail, "+359200", "secret1", UserRole.VET);

        mockMvc.perform(get("/users")
                        .param("q", suffix)
                        .param("role", "VET")
                        .param("sort", "email")
                        .param("dir", "desc")
                        .param("size", "1")
                        .session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(highEmail)))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString(lowEmail))))
                .andExpect(content().string(containsString("Напред")));

        mockMvc.perform(get("/users")
                        .param("q", suffix)
                        .param("role", "VET")
                        .param("sort", "email")
                        .param("dir", "desc")
                        .param("page", "1")
                        .param("size", "1")
                        .session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(lowEmail)))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString(highEmail))))
                .andExpect(content().string(containsString("Назад")));
    }

    @Test
    void adminSearchFindsStudentsToo() throws Exception {
        MvcResult login = mockMvc.perform(post("/login")
                        .param("email", "admin@hades.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        mockMvc.perform(get("/users")
                        .param("q", "Alex Student")
                        .session((MockHttpSession) login.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Alex Student")))
                .andExpect(content().string(containsString("alex@student.local")));
    }

    @Test
    void adminAnalyticsShowsRegistrationPeriodsAndInsights() throws Exception {
        MvcResult login = mockMvc.perform(post("/login")
                        .param("email", "admin@hades.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();

        mockMvc.perform(get("/user-analytics")
                        .param("period", "year")
                        .session((MockHttpSession) login.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Активност на потребителите")))
                .andExpect(content().string(containsString("365 дни")))
                .andExpect(content().string(containsString("Интелигентен анализ")))
                .andExpect(content().string(containsString("Alex Student")))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("${dashboard"))));
    }

    @Test
    void onlyAdminsCanCreateJitsiMeetingsAndUsersCanJoinTheCreatedRoom() throws Exception {
        var admin = userService.authenticate("admin@hades.local", "password");
        EventForm form = new EventForm();
        form.setOrganizerId(admin.getId());
        form.setTitle("Meeting test " + UUID.randomUUID());
        form.setDescription("Online meeting authorization test.");
        form.setCategory("Test");
        form.setLocation("Online");
        form.setCapacity(10);
        form.setTicketPrice(BigDecimal.ZERO);
        form.setStartsAt(LocalDateTime.now().plusDays(1));
        form.setEndsAt(form.getStartsAt().plusHours(1));
        form.setPublished(true);
        var event = eventService.create(form);

        MvcResult studentLogin = mockMvc.perform(post("/login")
                        .param("email", "alex@student.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        mockMvc.perform(post("/events/" + event.getId() + "/online-meeting")
                        .session((MockHttpSession) studentLogin.getRequest().getSession()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/events/" + event.getId()));
        assertThat(onlineMeetingService.findForEvent(event.getId())).isEmpty();

        MvcResult organizerLogin = mockMvc.perform(post("/login")
                        .param("email", "mira@school.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        mockMvc.perform(post("/events/" + event.getId() + "/online-meeting")
                        .session((MockHttpSession) organizerLogin.getRequest().getSession()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/events/" + event.getId()));
        assertThat(onlineMeetingService.findForEvent(event.getId())).isEmpty();

        MvcResult adminLogin = mockMvc.perform(post("/login")
                        .param("email", "admin@hades.local")
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        MockHttpSession adminSession = (MockHttpSession) adminLogin.getRequest().getSession();
        mockMvc.perform(post("/events/" + event.getId() + "/online-meeting").session(adminSession))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/events/" + event.getId()));

        var meeting = onlineMeetingService.findForEvent(event.getId()).orElseThrow();
        assertThat(meeting.getCreatedBy()).isEqualTo(admin.getId());
        assertThat(meeting.getRoomName()).startsWith("hades-event-");

        mockMvc.perform(get("/events/" + event.getId())
                        .session((MockHttpSession) studentLogin.getRequest().getSession()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("meet.jit.si/external_api.js")))
                .andExpect(content().string(containsString(meeting.getRoomName())));
    }

}
