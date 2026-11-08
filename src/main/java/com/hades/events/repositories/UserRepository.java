package com.hades.events.repositories;

import com.hades.events.models.AppUser;
import com.hades.events.models.UserRole;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    private static final RowMapper<AppUser> ROW_MAPPER = (rs, rowNum) -> {
        AppUser user = new AppUser();
        user.setId(rs.getObject("id", UUID.class));
        user.setDisplayName(rs.getString("display_name"));
        user.setEmail(rs.getString("email"));
        user.setPhone(rs.getString("phone"));
        user.setPasswordHash(rs.getString("password_hash"));
        user.setRole(UserRole.valueOf(rs.getString("role")));
        user.setRegisteredAt(rs.getTimestamp("registered_at").toLocalDateTime());
        user.setActive(rs.getBoolean("active"));
        return user;
    };

    private final JdbcTemplate jdbc;

    public UserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public AppUser save(AppUser user) {
        int updated = jdbc.update("""
                UPDATE app_users
                SET display_name = ?, email = ?, phone = ?, password_hash = ?, role = ?, registered_at = ?, active = ?
                WHERE id = ?
                """,
                user.getDisplayName(),
                user.getEmail(),
                user.getPhone(),
                user.getPasswordHash(),
                user.getRole().name(),
                user.getRegisteredAt(),
                user.isActive(),
                user.getId());
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO app_users (id, display_name, email, phone, password_hash, role, registered_at, active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    user.getId(),
                    user.getDisplayName(),
                    user.getEmail(),
                    user.getPhone(),
                    user.getPasswordHash(),
                    user.getRole().name(),
                    user.getRegisteredAt(),
                    user.isActive());
        }
        return user;
    }

    public Optional<AppUser> findById(UUID id) {
        return jdbc.query("SELECT * FROM app_users WHERE id = ?", ROW_MAPPER, id)
                .stream()
                .findFirst();
    }

    public Optional<AppUser> findByEmail(String email) {
        return jdbc.query("SELECT * FROM app_users WHERE email = ?", ROW_MAPPER, email)
                .stream()
                .findFirst();
    }

    public boolean existsByEmail(String email) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM app_users WHERE email = ?", Integer.class, email);
        return count != null && count > 0;
    }

    public boolean existsByEmailExcept(String email, UUID id) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM app_users WHERE email = ? AND id <> ?", Integer.class, email, id);
        return count != null && count > 0;
    }

    public List<AppUser> findAll() {
        return jdbc.query("SELECT * FROM app_users ORDER BY display_name", ROW_MAPPER);
    }

    public List<AppUser> findByRole(UserRole role) {
        return jdbc.query("SELECT * FROM app_users WHERE role = ? AND active = TRUE ORDER BY display_name", ROW_MAPPER, role.name());
    }

    public List<AppUser> findByRoles(UserRole... roles) {
        List<UserRole> acceptedRoles = new ArrayList<>(List.of(roles));
        String placeholders = String.join(",", acceptedRoles.stream().map(role -> "?").toList());
        return jdbc.query(
                "SELECT * FROM app_users WHERE role IN (" + placeholders + ") AND active = TRUE ORDER BY display_name",
                ROW_MAPPER,
                acceptedRoles.stream().map(UserRole::name).toArray());
    }

    public List<AppUser> orderUsers() {
        return jdbc.query("SELECT * FROM app_users WHERE active = TRUE ORDER BY display_name, registered_at", ROW_MAPPER);
    }
}
