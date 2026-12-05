package com.example.qarin.dto;

import com.example.qarin.domain.Role;
import com.example.qarin.domain.RfqStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.Instant;
import java.time.LocalDate;

/** Platform administration: accounts, companies, insurers and every request. */
public final class AdminDtos {
    private AdminDtos() {
    }

    public record AdminUser(Long id, String email, String fullName, Role role,
                            Long companyId, String companyName, Long insurerId, String insurerName,
                            boolean active, boolean mustChangePassword, Instant createdAt, Instant lastLoginAt) {
    }

    public record NewCompany(@NotBlank String name,
                             @Pattern(regexp = "\\d{10}", message = "السجل التجاري 10 أرقام") String crNumber,
                             String sector, String city, LocalDate foundedOn) {
    }

    public record NewInsurer(@NotBlank String nameAr, @NotBlank String nameEn, String color) {
    }

    /**
     * A client account belongs to a company (existing or new); an insurer account to an insurer (existing or new).
     * Admin accounts belong to neither.
     */
    public record CreateUserRequest(@NotBlank @Email String email, @NotBlank String fullName, @NotNull Role role,
                                    Long companyId, @Valid NewCompany newCompany,
                                    Long insurerId, @Valid NewInsurer newInsurer) {
    }

    /** The temporary password is returned once, for the admin to hand over; only its hash is stored. */
    public record IssuedPassword(AdminUser user, String temporaryPassword) {
    }

    public record SetActiveRequest(@NotNull Boolean active) {
    }

    public record AdminCompany(Long id, String name, String crNumber, String sector, String city, LocalDate foundedOn,
                               int users, int requests, int openRequests) {
    }

    public record AdminInsurer(Long id, String nameAr, String nameEn, String color,
                               int users, int quotes, int won, int pricingNow) {
    }

    public record AdminRfq(Long id, String reference, String title, Long companyId, String companyName, RfqStatus status,
                           int members, int classes, int quotes, int pricing, LocalDate policyStart, LocalDate deadline,
                           Instant createdAt, String awardedTo) {
    }

    public record AdminStats(int clients, int insurers, int users, int suspended, int openRequests, int quotes,
                             int pendingPasswordChange) {
    }
}
