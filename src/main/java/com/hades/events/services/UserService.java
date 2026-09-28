package com.hades.events.services;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserRole;
import com.hades.events.repositories.UserRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class UserService {
    private static final String SEEDED_PASSWORD = "password";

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

    public AppUser get(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
    }

    public List<AppUser> allUsers() {
        return userRepository.findAll();
    }

    public List<AppUser> students() {
        return userRepository.findByRole(UserRole.STUDENT);
    }

    public List<AppUser> eventManagers() {
        return userRepository.findByRoles(UserRole.ORGANIZER, UserRole.SUPER_ADMIN);
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    public List<AppUser> orderUsers() {
        return userRepository.orderUsers();
    }
}
