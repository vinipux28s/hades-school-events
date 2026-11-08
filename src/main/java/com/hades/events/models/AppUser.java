package com.hades.events.models;

import java.time.LocalDateTime;
import java.util.UUID;

public class AppUser {
    private UUID id = UUID.randomUUID();
    private String displayName = "";
    private String email = "";
    private String phone = "";
    private String passwordHash;
    private UserRole role = UserRole.STUDENT;
    private LocalDateTime registeredAt = LocalDateTime.now();
    private boolean active = true;





    public AppUser() {
    }

    public AppUser(String displayName, String email, UserRole role) {
        this.displayName = displayName;
        this.email = email;
        this.role = role;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone == null ? "" : phone;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public UserRole getRole() {
        return role;
    }

    public void setRole(UserRole role) {
        this.role = role;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }
}


