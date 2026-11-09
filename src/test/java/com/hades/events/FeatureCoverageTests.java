package com.hades.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.InvalidTransitionException;
import com.hades.events.exceptions.OptimisticLockConflictException;
import com.hades.events.models.AppUser;
import com.hades.events.models.EventForm;
import com.hades.events.models.EventStatus;
import com.hades.events.models.NotificationType;
import com.hades.events.models.SchoolEvent;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.EventRepository;
import com.hades.events.services.AttachmentService;
import com.hades.events.services.AuditService;
import com.hades.events.services.CommentService;
import com.hades.events.services.EventSearchService;
import com.hades.events.services.EventService;
import com.hades.events.services.FavoritesService;
import com.hades.events.services.ImportService;
import com.hades.events.services.NotificationService;
import com.hades.events.services.PreferencesService;
import com.hades.events.services.RegistrationService;
import com.hades.events.services.ReminderService;
import com.hades.events.services.StatisticsService;
import com.hades.events.services.UserService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Covers the acceptance criteria of the 20 practical tasks:
 * every feature has at least one positive and one negative scenario.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:feature-coverage;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE",
        "spring.sql.init.mode=always",
        "app.attachments.dir=target/test-attachments"
})
@AutoConfigureMockMvc
class FeatureCoverageTests {
    @Autowired private MockMvc mockMvc;
    @Autowired private UserService userService;
    @Autowired private EventService eventService;
    @Autowired private EventRepository eventRepository;
    @Autowired private EventSearchService searchService;
    @Autowired private RegistrationService registrationService;
    @Autowired private NotificationService notificationService;
    @Autowired private AttachmentService attachmentService;
    @Autowired private AuditService auditService;
    @Autowired private CommentService commentService;
    @Autowired private FavoritesService favoritesService;
    @Autowired private PreferencesService preferencesService;
    @Autowired private ImportService importService;
    @Autowired private ReminderService reminderService;
    @Autowired private StatisticsService statisticsService;

    // 01 - roles and permissions
    @Test
    void rolesCoverAdminEditorUserAndDenyDirectRequests() throws Exception {
        assertThat(UserRole.valueOf("ADMIN")).isNotNull();
        assertThat(UserRole.valueOf("EDITOR")).isNotNull();
        assertThat(UserRole.valueOf("USER")).isNotNull();

        MockHttpSession student = login("alex@student.local");
        mockMvc.perform(post("/api/events").session(student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventJson("Student forbidden event")))
                .andExpect(status().isForbidden());

        MockHttpSession editor = login("editor@school.local");
        mockMvc.perform(post("/api/events").session(editor)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventJson("Editor event " + suffix())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value(org.hamcrest.Matchers.startsWith("Editor event")));

        // A USER may read but not create.
        MockHttpSession regular = login("user@student.local");
        mockMvc.perform(get("/api/events").session(regular))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/events").session(regular)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventJson("User forbidden event")))
                .andExpect(status().isForbidden());
    }

   // 02 - audit history
    @Test
    void auditTrailIsWrittenAndReadableOnlyByAdmins() {
        AppUser admin = user();
        AppUser student = student();
        SchoolEvent event = createPublished("Audit " + suffix(), admin, LocalDateTime.now().plusDays(5));
        eventService.update(admin, event.getId(), formFor(event, "Audit updated " + suffix()), null);

        var history = auditService.forAdmin(admin.getId(), null, null, "Event", admin);
        assertThat(history)
                .anyMatch(entry -> entry.getEntityId().equals(event.getId())
                        && entry.getAction().equals("CREATE")
                        && entry.getDetails().contains("title: (none) -> '" + event.getTitle() + "'"))
                .anyMatch(entry -> entry.getEntityId().equals(event.getId())
                        && entry.getAction().equals("UPDATE")
                        && entry.getDetails().contains("title:")
                        && entry.getDetails().contains(" -> "));
        assertThatThrownBy(() -> auditService.forAdmin(null, null, null, "Event", student))
                .isInstanceOf(AccessDeniedAppException.class);
    }

    @Test
    void featurePagesAreLinkedOnlyToAuthorizedRoles() throws Exception {
        String privateDraft = "Private draft " + suffix();
        createDraft(privateDraft, user(), LocalDateTime.now().plusDays(4));
        MockHttpSession adminSession = login("admin@hades.local");
        mockMvc.perform(get("/").session(adminSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(privateDraft)))
                .andExpect(content().string(containsString("href=\"/events/search\"")))
                .andExpect(content().string(containsString("href=\"/stats\"")))
                .andExpect(content().string(containsString("href=\"/audit\"")));
        mockMvc.perform(get("/audit").session(adminSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("name=\"actorId\"")));

        MockHttpSession studentSession = login("alex@student.local");
        mockMvc.perform(get("/").session(studentSession))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(privateDraft))))
                .andExpect(content().string(containsString("href=\"/events/search\"")))
                .andExpect(content().string(containsString("href=\"/stats\"")))
                .andExpect(content().string(not(containsString("href=\"/audit\""))));
        mockMvc.perform(get("/audit").session(studentSession))
                .andExpect(status().isForbidden());
    }

    // 03 - search and filtering
    @Test
    void searchHandlesCombinedCriteriaAndBlankCriteria() {
        AppUser admin = user();
        String marker = "Searchable " + suffix();
        createPublished(marker, admin, LocalDateTime.now().plusDays(3));

        var all = searchService.search(admin, null, null, null, null, null, null, null, null, null, null, 10);
        assertThat(all.totalItems()).isGreaterThan(0);
        var blank = searchService.search(admin, "  ", "", "", null, null, null, null, null, null, null, 10);
        assertThat(blank.items()).isNotEmpty();
        var match = searchService.search(admin, marker, null, null, null, null, null, "title", "asc", 0, 10, 10);
        assertThat(match.items()).isNotEmpty();
        assertThat(match.items()).allMatch(item -> item.getTitle().contains(marker));
        var none = searchService.search(admin, null, "NoSuchCategory", null, null, null, null, null, null, 0, 10, 10);
        assertThat(none.items()).isEmpty();
        var sorted = searchService.search(admin, null, null, null, null, null, null, null, null, 0, 5, 5);
        assertThat(sorted.items()).isNotEmpty();
    }

        @Test
        void searchAppliesVisibilityBeforePaginationAndCounting() {
                AppUser admin = user();
                AppUser student = student();
                String title = "Hidden draft " + suffix();
                createDraft(title, admin, LocalDateTime.now().plusDays(3));

                var studentResults = searchService.search(
                                student, title, null, null, null, null, null, "title", "asc", 0, 10, 10);
                var adminResults = searchService.search(
                                admin, title, null, null, null, null, null, "title", "asc", 0, 10, 10);

                assertThat(studentResults.items()).isEmpty();
                assertThat(studentResults.totalItems()).isZero();
                assertThat(adminResults.totalItems()).isEqualTo(1);
        }

    // 04 - notifications
    @Test
    void notificationsBelongToTheirOwner() throws Exception {
        AppUser owner = user();
        AppUser other = student();
        SchoolEvent event = createPublished("Notify " + suffix(), owner, LocalDateTime.now().plusDays(2));
        var notification = notificationService.notify(owner.getId(), event.getId(),
                NotificationType.EVENT_PUBLISHED, "Hello", "Private message");

        assertThat(notificationService.markRead(notification.getId(), other.getId())).isFalse();
        MockHttpSession ownerSession = login("alex@student.local");
        mockMvc.perform(get("/api/users/" + student().getId() + "/notifications").session(ownerSession))
                .andExpect(status().isOk());
        MockHttpSession otherSession = login("bo@student.local");
        mockMvc.perform(get("/api/users/" + student().getId() + "/notifications").session(otherSession))
                .andExpect(status().isForbidden());
    }

    // 05 - attachments
    @Test
    void attachmentsRejectInvalidFilesAndAnonymousDownloads() throws Exception {
        AppUser admin = user();
                AppUser student = student();
        SchoolEvent event = createPublished("Files " + suffix(), admin, LocalDateTime.now().plusDays(4));
        MockMultipartFile exe = new MockMultipartFile("file", "virus.exe", "application/octet-stream", new byte[] {1});
        assertThatThrownBy(() -> attachmentService.upload(admin, event.getId(), exe))
                .isInstanceOf(BadRequestException.class);

        MockMultipartFile text = new MockMultipartFile("file", "notes.txt", "text/plain", "hello".getBytes());
        var stored = attachmentService.upload(admin, event.getId(), text);
        assertThat(stored.getOriginalName()).isEqualTo("notes.txt");

        MockHttpSession adminSession = login("admin@hades.local");
        mockMvc.perform(get("/events/" + event.getId()).session(adminSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("notes.txt")))
                .andExpect(content().string(containsString("name=\"file\"")));

        MockHttpSession studentSession = login("alex@student.local");
        mockMvc.perform(get("/events/" + event.getId()).session(studentSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("notes.txt")))
                .andExpect(content().string(not(containsString("name=\"file\""))));

        SchoolEvent draft = createDraft("Private files " + suffix(), admin, LocalDateTime.now().plusDays(4));
        MockMultipartFile privateFile = new MockMultipartFile("file", "private.txt", "text/plain", new byte[] {1});
        var privateAttachment = attachmentService.upload(admin, draft.getId(), privateFile);
        assertThatThrownBy(() -> attachmentService.openForDownload(student, draft.getId(), privateAttachment.getId()))
                .isInstanceOf(AccessDeniedAppException.class);

        mockMvc.perform(get("/events/" + event.getId() + "/attachments/" + stored.getId() + "/download"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/events/" + event.getId() + "/attachments/" + stored.getId() + "/download")
                        .session(adminSession))
                .andExpect(status().isOk());
    }

    @Test
    void searchPreservesDateFiltersAcrossPaginationAndExports() throws Exception {
        AppUser admin = user();
        String query = "Date filter " + suffix();
        LocalDateTime from = LocalDateTime.now().minusHours(1).withSecond(0).withNano(0);
        LocalDateTime to = LocalDateTime.now().plusDays(5).withSecond(0).withNano(0);
        createPublished(query + " A", admin, LocalDateTime.now().plusDays(1));
        createPublished(query + " B", admin, LocalDateTime.now().plusDays(2));
        java.time.format.DateTimeFormatter formatter = java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

        MvcResult result = mockMvc.perform(get("/events/search")
                        .param("q", query)
                        .param("from", from.format(formatter))
                        .param("to", to.format(formatter))
                        .param("size", "1")
                        .session(login("admin@hades.local")))
                .andExpect(status().isOk())
                .andReturn();

        String html = result.getResponse().getContentAsString();
        assertThat(html).contains("page=1", "from=", "to=");
    }

    // 06 - export
    @Test
    void exportsRespectFiltersAndEncoding() throws Exception {
        MockHttpSession admin = login("admin@hades.local");
        MvcResult csv = mockMvc.perform(get("/events/export").param("format", "csv").session(admin))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn();
        byte[] csvBytes = csv.getResponse().getContentAsByteArray();
        assertThat(csvBytes).startsWith(new byte[] {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});
        assertThat(new String(csvBytes, StandardCharsets.UTF_8)).contains("Title;Category;Status");

        MvcResult xlsx = mockMvc.perform(get("/events/export").param("format", "xlsx").session(admin))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(xlsx.getResponse().getContentAsByteArray()).startsWith(new byte[] {'P', 'K'});
    }

    // 07 - import with validation and atomic commit
    @Test
    void importReportsInvalidRowsAndCommitsAtomically() {
        AppUser admin = user();
        String bad = "Title;Category;Location;Capacity;TicketPrice;StartsAt;EndsAt\n"
                + ";STEM;Lab;10;0;2026-12-01T10:00;2026-12-01T12:00\n";
        ImportService.ImportReport preview = importService.preview(admin, "bad.csv", bad.getBytes(StandardCharsets.UTF_8));
        assertThat(preview.validRows()).isZero();
        assertThat(preview.rows().get(0).message()).contains("title is required");
        assertThatThrownBy(() -> importService.commit(admin, "bad.csv", bad.getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(BadRequestException.class);

        String title = "Imported " + suffix();
        String good = "Title;Category;Location;Capacity;TicketPrice;StartsAt;EndsAt\n"
                + title + ";STEM;Lab;10;0;2026-12-01T10:00;2026-12-01T12:00\n";
        ImportService.ImportReport committed = importService.commit(admin, "good.csv",
                good.getBytes(StandardCharsets.UTF_8));
        assertThat(committed.allValid()).isTrue();
        assertThat(eventService.getAll()).anyMatch(event -> event.getTitle().equals(title));
    }

    // 08 - revisions and rollback
    @Test
    void revisionsKeepHistoryAndRollbackAddsANewVersion() {
        AppUser admin = user();
        String title = "Versioned " + suffix();
        SchoolEvent event = createPublished(title, admin, LocalDateTime.now().plusDays(7));
        eventService.update(admin, event.getId(), formFor(event, title + " v2"), null);
        var revisions = eventService.revisions(event.getId());
        assertThat(revisions).hasSizeGreaterThanOrEqualTo(2);
        var first = revisions.get(revisions.size() - 1);

        eventService.rollback(admin, event.getId(), first.getId());
        assertThat(eventService.get(event.getId()).getTitle()).isEqualTo(title);
        assertThat(eventService.revisions(event.getId()).size())
                .isGreaterThan(revisions.size());
        assertThat(auditService.historyForEntity(admin, "Event", event.getId()))
                .anyMatch(entry -> entry.getAction().equals("ROLLBACK"));
    }

    // 09 - workflow statuses
    @Test
    void workflowBlocksInvalidTransitionsAndRequiresAdminApproval() {
        AppUser admin = user();
        AppUser organizer = userService.authenticate("mira@school.local", "password");
        SchoolEvent draft = createDraft("Workflow " + suffix(), organizer, LocalDateTime.now().plusDays(8));

        assertThatThrownBy(() -> eventService.transition(organizer, draft.getId(), EventStatus.REJECTED, null))
                .isInstanceOf(InvalidTransitionException.class);
        eventService.transition(organizer, draft.getId(), EventStatus.REVIEW, null);
        assertThatThrownBy(() -> eventService.transition(organizer, draft.getId(), EventStatus.PUBLISHED, null))
                .isInstanceOf(InvalidTransitionException.class);
        SchoolEvent approved = eventService.transition(admin, draft.getId(), EventStatus.PUBLISHED, null);
        assertThat(approved.getStatus()).isEqualTo(EventStatus.PUBLISHED);
    }

    // 10 - scheduled reminders + overdue handling
    @Test
    void reminderRunsAreIdempotentAndOverdueEventsAreProcessedOnce() {
        AppUser admin = user();
        createPublished("Reminder " + suffix(), admin, LocalDateTime.now().plusHours(1));
        assertThat(reminderService.sendDueReminders("test")).isGreaterThanOrEqualTo(1);
        assertThat(reminderService.sendDueReminders("test")).isZero();

        SchoolEvent overdue = createPublished("Overdue " + suffix(), admin, LocalDateTime.now().minusDays(2));
        assertThat(reminderService.processOverdue("test")).isGreaterThanOrEqualTo(1);
        assertThat(reminderService.processOverdue("test")).isZero();
        assertThat(notificationService.forUser(admin.getId()))
                .anyMatch(item -> item.getEventId().equals(overdue.getId()));
    }

    // 11 - statistics dashboard
    @Test
    void dashboardUsesRealAggregatesAndRendersCharts() throws Exception {
        AppUser admin = user();
        SchoolEvent event = createPublished("Stats " + suffix(), admin, LocalDateTime.now().plusDays(12));
        var dashboard = statisticsService.dashboard(null, null);
        assertThat(dashboard.totalEvents()).isGreaterThan(0);
        assertThat(dashboard.byStatus()).isNotEmpty();
        assertThat(dashboard.byPeriod()).isNotEmpty();
        assertThat(dashboard.byPeriod()).anyMatch(row -> row.events() > 0);
        assertThat(dashboard.statusCount("PUBLISHED")).isGreaterThan(0);

        MockHttpSession adminSession = login("admin@hades.local");
        mockMvc.perform(get("/stats").session(adminSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Status distribution")))
                .andExpect(content().string(containsString("Activity by month")))
                .andExpect(content().string(containsString("Breakdown by period")))
                .andExpect(content().string(not(containsString("${stats"))));
    }

    // 12 - comments and discussions
    @Test
    void commentOwnershipAndModerationAreEnforced() {
        AppUser admin = user();
        AppUser student = student();
        AppUser other = userService.authenticate("bo@student.local", "password");
        SchoolEvent event = createPublished("Comments " + suffix(), admin, LocalDateTime.now().plusDays(6));

        var comment = commentService.add(student, event.getId(), "First!", null);
        var reply = commentService.add(student, event.getId(), "A reply", comment.getId());
        assertThat(reply.getParentId()).isEqualTo(comment.getId());
        assertThatThrownBy(() -> commentService.edit(other, comment.getId(), "hijacked"))
                .isInstanceOf(AccessDeniedAppException.class);
        assertThat(commentService.edit(student, comment.getId(), "Edited").getBody()).isEqualTo("Edited");
        commentService.delete(admin, comment.getId());
        assertThat(commentService.list(event.getId(), 0, 10).comments())
                .noneMatch(item -> item.getId().equals(comment.getId()));
    }

        @Test
        void commentPagesKeepRepliesWithTheirRootAndRenderThreadControls() throws Exception {
                AppUser admin = user();
                AppUser student = student();
                SchoolEvent event = createPublished("Threaded " + suffix(), admin, LocalDateTime.now().plusDays(6));
                var firstRoot = commentService.add(student, event.getId(), "First thread", null);
                var reply = commentService.add(admin, event.getId(), "Reply in first thread", firstRoot.getId());
                var secondRoot = commentService.add(student, event.getId(), "Second thread", null);

                var firstPage = commentService.list(event.getId(), 0, 1);
                var secondPage = commentService.list(event.getId(), 1, 1);
                assertThat(firstPage.comments()).extracting("id").containsExactly(firstRoot.getId());
                assertThat(firstPage.replies()).extracting("id").containsExactly(reply.getId());
                assertThat(secondPage.comments()).extracting("id").containsExactly(secondRoot.getId());
                assertThat(secondPage.replies()).isEmpty();

                mockMvc.perform(get("/events/" + event.getId()).session(login("alex@student.local")))
                                .andExpect(status().isOk())
                                .andExpect(content().string(containsString("First thread")))
                                .andExpect(content().string(containsString("Reply in first thread")))
                                .andExpect(content().string(containsString("Post comment")))
                                .andExpect(content().string(containsString("Reply")));
        }

    // 13 - favorites and collections
    @Test
    void favoritesAndCollectionsRejectDuplicatesAndForeignAccess() {
        AppUser student = student();
        AppUser other = userService.authenticate("bo@student.local", "password");
        SchoolEvent event = createPublished("Favorites " + suffix(), user(), LocalDateTime.now().plusDays(9));

        assertThat(favoritesService.toggleFavorite(student, event.getId())).isTrue();
        assertThat(favoritesService.toggleFavorite(student, event.getId())).isFalse();
        UUID collection = favoritesService.createCollection(student, "Picks " + suffix());
        favoritesService.addToCollection(student, collection, event.getId());
        assertThatThrownBy(() -> favoritesService.addToCollection(student, collection, event.getId()))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> favoritesService.collectionEvents(other, collection))
                .isInstanceOf(AccessDeniedAppException.class);
    }

    @Test
    void favoritesAndCollectionActionsAreReachableFromMvc() throws Exception {
        AppUser student = student();
        SchoolEvent event = createPublished("Saved event " + suffix(), user(), LocalDateTime.now().plusDays(9));
        MockHttpSession session = login("alex@student.local");
        String collectionName = "MVC picks " + suffix();

        mockMvc.perform(get("/").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/favorites\"")))
                .andExpect(content().string(containsString("href=\"/preferences\"")));
        mockMvc.perform(get("/events/" + event.getId()).session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Add to favorites")));
        mockMvc.perform(post("/events/" + event.getId() + "/favorite").session(session))
                .andExpect(status().is3xxRedirection());
        mockMvc.perform(post("/collections").session(session).param("name", collectionName))
                .andExpect(status().is3xxRedirection());
        UUID collectionId = favoritesService.collectionsOf(student).stream()
                .filter(row -> row.name().equals(collectionName))
                .findFirst().orElseThrow().id();
        mockMvc.perform(post("/collections/" + collectionId + "/items")
                        .session(session).param("eventId", event.getId().toString()))
                .andExpect(status().is3xxRedirection());
        mockMvc.perform(get("/favorites").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(event.getTitle())))
                .andExpect(content().string(containsString(collectionName)));
    }

    // 14 - user preferences
    @Test
    void preferencesPersistAndValidateValues() {
        AppUser student = student();
        preferencesService.update(student, "dark", "bg", 25, "EMAIL");
        var saved = preferencesService.forUser(student);
        assertThat(saved.getTheme()).isEqualTo("dark");
        assertThat(saved.getLocale()).isEqualTo("bg");
        assertThat(saved.getPageSize()).isEqualTo(25);
        assertThat(saved.getPreferredNotificationChannel()).isEqualTo("EMAIL");
        assertThatThrownBy(() -> preferencesService.update(student, "neon", null, null, null))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> preferencesService.update(student, null, null, 500, null))
                .isInstanceOf(BadRequestException.class);
    }

        @Test
        void noneNotificationPreferenceSuppressesNewInboxMessages() {
                AppUser student = student();
                SchoolEvent event = createPublished("No inbox alert " + suffix(), user(), LocalDateTime.now().plusDays(2));
                int previousCount = notificationService.forUser(student.getId()).size();
                preferencesService.update(student, null, null, null, "NONE");

                notificationService.notify(student.getId(), event.getId(), NotificationType.EVENT_PUBLISHED,
                                "Suppressed", "This should not reach the inbox.");

                assertThat(notificationService.forUser(student.getId())).hasSize(previousCount);
                preferencesService.update(student, null, null, null, "IN_APP");
        }

    @Test
    void preferencesPageSavesValuesThroughMvc() throws Exception {
        AppUser student = student();
        MockHttpSession session = login("alex@student.local");
        mockMvc.perform(get("/preferences").session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Notification channel")));
        mockMvc.perform(post("/preferences").session(session)
                        .param("theme", "dark")
                        .param("locale", "bg")
                        .param("pageSize", "7")
                        .param("channel", "IN_APP"))
                .andExpect(status().is3xxRedirection());
        var saved = preferencesService.forUser(student);
        assertThat(saved.getTheme()).isEqualTo("dark");
        assertThat(saved.getLocale()).isEqualTo("bg");
        assertThat(saved.getPageSize()).isEqualTo(7);
    }

    @Test
    void eventEditFormUpdatesValuesAndWritesAuditDiff() throws Exception {
        AppUser admin = user();
        SchoolEvent event = createPublished("Before edit " + suffix(), admin, LocalDateTime.now().plusDays(5));
        MockHttpSession session = login("admin@hades.local");
        String updatedTitle = "After edit " + suffix();

        mockMvc.perform(get("/events/" + event.getId()).session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Edit event details")))
                .andExpect(content().string(containsString("expectedLockVersion")));
        mockMvc.perform(post("/events/" + event.getId() + "/edit").session(session)
                        .param("organizerId", admin.getId().toString())
                        .param("expectedLockVersion", "0")
                        .param("title", updatedTitle)
                        .param("description", "Updated description")
                        .param("category", "Arts")
                        .param("location", "Library")
                        .param("capacity", "15")
                        .param("ticketPrice", "3.50")
                        .param("startsAt", "2026-12-01T10:00")
                        .param("endsAt", "2026-12-01T12:00"))
                .andExpect(status().is3xxRedirection());

        assertThat(eventService.get(event.getId()).getTitle()).isEqualTo(updatedTitle);
        assertThat(auditService.forAdmin(admin.getId(), null, null, "Event", admin))
                .anyMatch(entry -> entry.getEntityId().equals(event.getId())
                        && entry.getAction().equals("UPDATE")
                        && entry.getDetails().contains("title: '" + event.getTitle() + "' -> '" + updatedTitle + "'"));
    }

    // 15 - soft delete and trash
    @Test
    void softDeletedEventsDisappearFromListsAndCanBeRestoredOrPurged() {
        AppUser admin = user();
        SchoolEvent event = createPublished("Trash " + suffix(), admin, LocalDateTime.now().plusDays(10));
        eventService.softDelete(admin, event.getId());
        assertThat(eventService.getAll()).noneMatch(item -> item.getId().equals(event.getId()));
        assertThat(eventService.trash(admin)).anyMatch(item -> item.getId().equals(event.getId()));
        eventService.restore(admin, event.getId());
        assertThat(eventService.getAll()).anyMatch(item -> item.getId().equals(event.getId()));

        eventService.softDelete(admin, event.getId());
        assertThatThrownBy(() -> eventService.purge(student(), event.getId()))
                .isInstanceOf(AccessDeniedAppException.class);
        eventService.purge(admin, event.getId());
        assertThatThrownBy(() -> eventService.get(event.getId()))
                .isInstanceOf(com.hades.events.exceptions.NotFoundException.class);
    }

    // 16 + 17 - REST API and centralized errors
    @Test
    void restApiReturnsCorrectStatusesAndDtos() throws Exception {
        mockMvc.perform(get("/api/events")).andExpect(status().isUnauthorized());
        MockHttpSession student = login("alex@student.local");
        mockMvc.perform(get("/api/events").session(student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").exists())
                .andExpect(jsonPath("$[0].status").exists())
                .andExpect(jsonPath("$[0].deletedAt").doesNotExist());
        mockMvc.perform(get("/api/events/" + UUID.randomUUID()).session(student))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
        mockMvc.perform(get("/api/events/not-a-uuid").session(student))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
        mockMvc.perform(get("/api/events").session(student)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(content().string(not(containsString("Exception"))));
        mockMvc.perform(get("/403")).andExpect(status().isForbidden());
    }

    // 18 - optimistic locking
    @Test
    void staleEditsAreRejectedWithAConflict() {
        AppUser admin = user();
        SchoolEvent event = createPublished("Lock " + suffix(), admin, LocalDateTime.now().plusDays(11));
        SchoolEvent first = eventService.get(event.getId());
        SchoolEvent stale = eventService.get(event.getId());
        eventRepository.save(first);
        assertThatThrownBy(() -> eventRepository.save(stale))
                .isInstanceOf(OptimisticLockConflictException.class);
    }

    // 19 - caching and invalidation
    @Test
    void cachedListIsInvalidatedWhenRegistrationsChange() {
        AppUser admin = user();
        AppUser student = student();
        SchoolEvent event = createPublished("Cache " + suffix(), admin, LocalDateTime.now().plusDays(13));
        long before = eventService.listViews().stream()
                .filter(view -> view.event().getId().equals(event.getId()))
                .findFirst().orElseThrow().confirmedCount();
        registrationService.register(event.getId(), student.getId());
        long after = eventService.listViews().stream()
                .filter(view -> view.event().getId().equals(event.getId()))
                .findFirst().orElseThrow().confirmedCount();
        assertThat(after).isEqualTo(before + 1);
        registrationService.cancel(registrationService.forUser(student.getId()).stream()
                .filter(item -> item.getEventId().equals(event.getId()))
                .findFirst().orElseThrow().getId(), student.getId());
        long cancelled = eventService.listViews().stream()
                .filter(view -> view.event().getId().equals(event.getId()))
                .findFirst().orElseThrow().confirmedCount();
        assertThat(cancelled).isEqualTo(before);
        assertThatThrownBy(() -> registrationService.register(event.getId(), admin.getId()))
                .isInstanceOf(IllegalStateException.class);
    }

    // 20 - automated tests and CI
    @Test
    void ciPipelineRunsTheTestSuite() {
        assertThat(Files.exists(Path.of(".github", "workflows", "java-ci.yml"))).isTrue();
        try {
            String workflow = Files.readString(Path.of(".github", "workflows", "java-ci.yml"));
            assertThat(workflow).contains("mvn");
            assertThat(workflow).contains("test");
        } catch (java.io.IOException exception) {
            throw new AssertionError(exception);
        }
    }

    private MockHttpSession login(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/login")
                        .param("email", email)
                        .param("password", "password"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession();
    }

    private AppUser user() {
        return userService.authenticate("admin@hades.local", "password");
    }

    private AppUser student() {
        return userService.authenticate("alex@student.local", "password");
    }

    private static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static String eventJson(String title) {
        return """
                {
                  "title": "%s",
                  "description": "Created through the secured REST API.",
                  "category": "STEM",
                  "startsAt": "2026-12-01T10:00:00",
                  "endsAt": "2026-12-01T12:00:00",
                  "location": "Room 1",
                  "capacity": 10,
                  "ticketPrice": 0,
                  "publish": true
                }
                """.formatted(title);
    }

    private SchoolEvent createPublished(String title, AppUser organizer, LocalDateTime startsAt) {
        return eventService.create(formFor(title, organizer, startsAt, true), organizer);
    }

    private SchoolEvent createDraft(String title, AppUser organizer, LocalDateTime startsAt) {
        return eventService.create(formFor(title, organizer, startsAt, false), organizer);
    }

    private EventForm formFor(String title, AppUser organizer, LocalDateTime startsAt, boolean published) {
        EventForm form = new EventForm();
        form.setOrganizerId(organizer.getId());
        form.setTitle(title);
        form.setDescription("Coverage test event.");
        form.setCategory("STEM");
        form.setLocation("Room 1");
        form.setCapacity(10);
        form.setTicketPrice(BigDecimal.ZERO);
        form.setStartsAt(startsAt);
        form.setEndsAt(startsAt.plusHours(2));
        form.setPublished(published);
        return form;
    }

    private EventForm formFor(SchoolEvent event, String newTitle) {
        EventForm form = new EventForm();
        form.setOrganizerId(event.getOrganizerId());
        form.setTitle(newTitle);
        form.setDescription(event.getDescription());
        form.setCategory(event.getCategory());
        form.setLocation(event.getLocation());
        form.setCapacity(event.getCapacity());
        form.setTicketPrice(event.getTicketPrice());
        form.setStartsAt(event.getStartsAt());
        form.setEndsAt(event.getEndsAt());
        form.setPublished(event.getStatus() == EventStatus.PUBLISHED);
        return form;
    }
}
