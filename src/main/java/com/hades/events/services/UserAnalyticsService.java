package com.hades.events.services;

import com.hades.events.models.AppUser;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.function.Predicate;
import org.springframework.stereotype.Service;

@Service
public class UserAnalyticsService {
    private static final String TODAY = "today";
    private static final String WEEK = "week";
    private static final String MONTH = "month";
    private static final String YEAR = "year";

    private final UserService userService;
    private final IntelligentSystemsService intelligentSystemsService;

    public UserAnalyticsService(UserService userService, IntelligentSystemsService intelligentSystemsService) {
        this.userService = userService;
        this.intelligentSystemsService = intelligentSystemsService;
    }

    public RegistrationDashboard dashboard(String selectedPeriod) {
        List<AppUser> allUsers = userService.allUsers();
        List<PeriodDefinition> definitions = periodDefinitions();
        List<PeriodSummary> summaries = definitions.stream()
                .map(definition -> summarize(definition, allUsers))
                .toList();
        String period = definitions.stream().anyMatch(definition -> definition.key().equals(selectedPeriod))
                ? selectedPeriod
                : TODAY;
        PeriodSummary selected = summaries.stream()
                .filter(summary -> summary.key().equals(period))
                .findFirst()
                .orElseThrow();
        long today = count(find(definitions, TODAY), allUsers);
        long week = count(find(definitions, WEEK), allUsers);
        long month = count(find(definitions, MONTH), allUsers);
        long year = count(find(definitions, YEAR), allUsers);
        return new RegistrationDashboard(
                period,
                selected,
                summaries,
                allUsers.size(),
                intelligentSystemsService.analyzeRegistrationTrend(today, week, month, year),
                intelligentSystemsService.recommendRegistrationAction(today, week, month, year));
    }

    public List<AppUser> registeredToday() {
        return usersIn(find(periodDefinitions(), TODAY), userService.allUsers());
    }

    public List<AppUser> registeredLastWeek() {
        return usersIn(find(periodDefinitions(), WEEK), userService.allUsers());
    }

    public List<AppUser> registeredLastMonth() {
        return usersIn(find(periodDefinitions(), MONTH), userService.allUsers());
    }

    public List<AppUser> registeredLastYear() {
        return usersIn(find(periodDefinitions(), YEAR), userService.allUsers());
    }

    private PeriodSummary summarize(PeriodDefinition definition, List<AppUser> allUsers) {
        List<AppUser> users = usersIn(definition, allUsers);
        return new PeriodSummary(definition.key(), definition.label(), definition.description(), users.size(), users);
    }

    private List<AppUser> usersIn(PeriodDefinition definition, List<AppUser> allUsers) {
        return allUsers.stream()
                .filter(Objects::nonNull)
                .filter(user -> user.getRegisteredAt() != null)
                .filter(definition.predicate())
                .sorted(Comparator.comparing(AppUser::getRegisteredAt).reversed())
                .toList();
    }

    private long count(PeriodDefinition definition, List<AppUser> allUsers) {
        return usersIn(definition, allUsers).size();
    }

    private List<PeriodDefinition> periodDefinitions() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime todayStart = LocalDate.now().atStartOfDay();
        return List.of(
                new PeriodDefinition(TODAY, "Днес", "От началото на днешния ден", user -> inRange(user, todayStart, now)),
                new PeriodDefinition(WEEK, "7 дни", "Последните 7 дни", user -> inRange(user, now.minusDays(7), now)),
                new PeriodDefinition(MONTH, "30 дни", "Последните 30 дни", user -> inRange(user, now.minusDays(30), now)),
                new PeriodDefinition(YEAR, "365 дни", "Последните 365 дни", user -> inRange(user, now.minusDays(365), now)));
    }

    private PeriodDefinition find(List<PeriodDefinition> definitions, String key) {
        return definitions.stream()
                .filter(definition -> definition.key().equals(key))
                .findFirst()
                .orElseThrow();
    }

    private boolean inRange(AppUser user, LocalDateTime start, LocalDateTime end) {
        LocalDateTime registeredAt = user.getRegisteredAt();
        return !registeredAt.isBefore(start) && !registeredAt.isAfter(end);
    }

    private record PeriodDefinition(String key, String label, String description, Predicate<AppUser> predicate) {
    }

    public record PeriodSummary(
            String key,
            String label,
            String description,
            int count,
            List<AppUser> users) {
        public int barWidth(int maximum) {
            return maximum == 0 ? 0 : Math.max(6, count * 100 / maximum);
        }
    }

    public record RegistrationDashboard(
            String selectedPeriod,
            PeriodSummary selected,
            List<PeriodSummary> periods,
            int totalUsers,
            String intelligentInsight,
            String intelligentRecommendation) {
        public int maxPeriodCount() {
            return periods.stream().mapToInt(PeriodSummary::count).max().orElse(0);
        }
    }
}
