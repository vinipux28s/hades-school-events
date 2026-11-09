package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.UserRepository;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class UserService {
    private static final String SEEDED_PASSWORD = "password";
    private static final EnumSet<UserRole> MANAGED_ROLES = EnumSet.of(
            UserRole.ADMIN, UserRole.EDITOR, UserRole.USER, UserRole.VET, UserRole.RECEPTION);

    private final UserRepository userRepository;
    private final PasswordService passwordService;

    public UserService(UserRepository userRepository, PasswordService passwordService) {
        this.userRepository = userRepository;
        this.passwordService = passwordService;
    }

    public AppUser createSeedUser(String displayName, String email, UserRole role) {
        return userRepository.findByEmail(normalizeEmail(email))
                .map(user -> {
                    if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
                        user.setPasswordHash(passwordService.hash(SEEDED_PASSWORD));
                        return userRepository.save(user);
                    }
                    return user;
                })
                .orElseGet(() -> createUser(displayName, email, SEEDED_PASSWORD, role));
    }

    public AppUser registerStudent(String displayName, String email, String password) {
        return createUser(displayName, email, password, UserRole.STUDENT);
    }

    public AppUser authenticate(String email, String password) {
        return userRepository.findByEmail(normalizeEmail(email))
                .filter(AppUser::isActive)
                .filter(user -> passwordService.matches(password, user.getPasswordHash()))
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));
    }

    public AppUser createUser(String displayName, String email, String password, UserRole role) {
        String normalizedEmail = normalizeEmail(email);
        String normalizedName = displayName == null ? "" : displayName.trim();

        if (normalizedName.isBlank()) {
            throw new IllegalArgumentException("Display name is required.");
        }
        if (normalizedEmail.isBlank()) {
            throw new IllegalArgumentException("Email is required.");
        }
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Email is already registered.");
        }
        if (password == null || password.length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters.");
        }

        AppUser user = new AppUser(normalizedName, normalizedEmail, role);
        user.setPasswordHash(passwordService.hash(password));
        return userRepository.save(user);
    }

    public AppUser createManagedUser(AppUser actor, String displayName, String email, String phone, String password, UserRole role) {
        requireAdmin(actor);
        requireManagedRole(role);
        AppUser user = createUser(displayName, email, password, role);
        user.setPhone(normalizePhone(phone));
        return userRepository.save(user);
    }

    public AppUser updateProfile(AppUser actor, UUID id, String displayName, String email, String phone) {
        AppUser user = editableUser(actor, id);
        String normalizedName = displayName == null ? "" : displayName.trim();
        String normalizedEmail = normalizeEmail(email);
        if (normalizedName.isBlank()) {
            throw new IllegalArgumentException("Display name is required.");
        }
        if (normalizedEmail.isBlank()) {
            throw new IllegalArgumentException("Email is required.");
        }
        if (userRepository.existsByEmailExcept(normalizedEmail, id)) {
            throw new IllegalArgumentException("Email is already registered.");
        }
        user.setDisplayName(normalizedName);
        user.setEmail(normalizedEmail);
        user.setPhone(normalizePhone(phone));
        return userRepository.save(user);
    }

    public AppUser updateRole(AppUser actor, UUID id, UserRole role) {
        requireAdmin(actor);
        if (role == null) {
            throw new IllegalArgumentException("Role is required.");
        }
        AppUser user = get(id);
        user.setRole(role);
        return userRepository.save(user);
    }

    public void deactivate(AppUser actor, UUID id) {
        requireAdmin(actor);
        if (actor.getId().equals(id)) {
            throw new IllegalArgumentException("You cannot deactivate your own account.");
        }
        AppUser user = get(id);
        user.setActive(false);
        userRepository.save(user);
    }

    public AppUser get(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
    }

    public List<AppUser> allUsers() {
        return userRepository.findAll();
    }

    public List<AppUser> managedUsers() {
        return allUsers().stream()
                .filter(user -> MANAGED_ROLES.contains(user.getRole()))
                .toList();
    }

    public UserPage searchManagedUsers(String query, UserRole role, String sort, String direction, int page, int size) {
        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        int safeSize = Math.min(Math.max(size, 1), 20);
        Comparator<AppUser> comparator = userComparator(sort);
        if ("desc".equalsIgnoreCase(direction)) {
            comparator = comparator.reversed();
        }

        List<AppUser> filtered = allUsers().stream()
                .filter(user -> role == null || user.getRole() == role)
                .filter(user -> normalizedQuery.isBlank() || matchesUser(user, normalizedQuery))
                .sorted(comparator.thenComparing(AppUser::getId))
                .toList();

        int totalPages = Math.max(1, (int) Math.ceil(filtered.size() / (double) safeSize));
        int safePage = Math.min(Math.max(page, 0), totalPages - 1);
        int from = safePage * safeSize;
        int to = Math.min(from + safeSize, filtered.size());
        return new UserPage(filtered.subList(from, to), filtered.size(), safePage, safeSize, totalPages);
    }

    public List<AppUser> students() {
        return userRepository.findByRoles(UserRole.STUDENT, UserRole.USER);
    }

    public List<AppUser> eventManagers() {
        return userRepository.findByRoles(UserRole.EDITOR, UserRole.ORGANIZER, UserRole.SUPER_ADMIN, UserRole.ADMIN);
    }

    public List<UserRole> managedRoles() {
        return List.copyOf(MANAGED_ROLES);
    }

    public List<UserRole> searchableRoles() {
        return List.of(UserRole.values());
    }

    public boolean isAdmin(AppUser user) {
        return user != null && (user.getRole() == UserRole.ADMIN || user.getRole() == UserRole.SUPER_ADMIN);
    }

    private AppUser editableUser(AppUser actor, UUID id) {
        AppUser user = get(id);
        if (!isAdmin(actor) && !actor.getId().equals(id)) {
            throw new IllegalArgumentException("Only administrators can update another user.");
        }
        return user;
    }

    private void requireAdmin(AppUser actor) {
        if (!isAdmin(actor)) {
            throw new IllegalArgumentException("Only administrators can manage users.");
        }
    }

    private void requireManagedRole(UserRole role) {
        if (!MANAGED_ROLES.contains(role)) {
            throw new IllegalArgumentException("Unsupported user role.");
        }
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private String normalizePhone(String phone) {
        return phone == null ? "" : phone.trim();
    }

    private boolean matchesUser(AppUser user, String query) {
        return user.getDisplayName().toLowerCase(Locale.ROOT).contains(query)
                || user.getEmail().toLowerCase(Locale.ROOT).contains(query)
                || user.getPhone().toLowerCase(Locale.ROOT).contains(query)
                || user.getRole().name().toLowerCase(Locale.ROOT).contains(query);
    }

    private Comparator<AppUser> userComparator(String sort) {
        return switch (sort == null ? "" : sort) {
            case "email" -> Comparator.comparing(AppUser::getEmail, String.CASE_INSENSITIVE_ORDER);
            case "phone" -> Comparator.comparing(AppUser::getPhone, String.CASE_INSENSITIVE_ORDER);
            case "role" -> Comparator.comparing(user -> user.getRole().name());
            case "status" -> Comparator.comparing(AppUser::isActive).reversed();
            default -> Comparator.comparing(AppUser::getDisplayName, String.CASE_INSENSITIVE_ORDER);
        };
    }

    public List<AppUser> orderUsers() {
        return userRepository.orderUsers();
    }

    public record UserPage(
            List<AppUser> users,
            int totalItems,
            int page,
            int size,
            int totalPages) {
        public int displayPage() {
            return page + 1;
        }

        public boolean hasPrevious() {
            return page > 0;
        }

        public boolean hasNext() {
            return page + 1 < totalPages;
        }
    }
}
