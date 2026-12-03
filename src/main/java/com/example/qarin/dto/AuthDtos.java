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

    public record RegisterRequest(
            @NotBlank String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8) String password,
            @NotBlank String companyName,
            String crNumber,
            String sector,
            String city) {
    }

    public record UserDto(Long id, String email, String fullName, Role role,
                          Long companyId, String companyName, Long insurerId, String insurerName) {
    }

    public record AuthResponse(String token, UserDto user) {
    }
}
