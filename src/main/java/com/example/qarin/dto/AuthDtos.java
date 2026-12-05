package com.example.qarin.dto;

import com.example.qarin.domain.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
    }

    public record ChangePasswordRequest(@NotBlank String currentPassword,
                                        @NotBlank @Size(min = 8, message = "كلمة المرور 8 أحرف على الأقل") String newPassword) {
    }

    public record UserDto(Long id, String email, String fullName, Role role,
                          Long companyId, String companyName, Long insurerId, String insurerName,
                          boolean mustChangePassword) {
    }

    public record AuthResponse(String token, UserDto user) {
    }
}
