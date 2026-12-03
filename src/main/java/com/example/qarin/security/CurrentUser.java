package com.example.qarin.security;

import com.example.qarin.domain.Role;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.Collection;
import java.util.List;

/** Authenticated principal. Holds ids only, so no lazy entity loading outside transactions. */
public record CurrentUser(Long id, String email, String fullName, Role role, Long companyId, Long insurerId) {
    public Collection<? extends GrantedAuthority> authorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }
}
