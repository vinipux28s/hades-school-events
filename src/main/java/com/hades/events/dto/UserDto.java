package com.hades.events.dto;

import com.hades.events.models.AppUser;
import java.util.UUID;

/** Externally visible user representation; the password hash is never exposed. */
public record UserDto(UUID id, String displayName, String email, String phone, String role, boolean active) {
    public static UserDto from(AppUser user) {
        return new UserDto(user.getId(), user.getDisplayName(), user.getEmail(), user.getPhone(),
                user.getRole().name(), user.isActive());
    }
}
