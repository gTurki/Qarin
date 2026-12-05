package com.example.qarin.dto;

import com.example.qarin.domain.BenefitSpec;
import com.example.qarin.domain.RfqStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class RfqDtos {
    private RfqDtos() {
    }

    public record HospitalDto(Long id, String nameEn, String nameAr, String city, String type, Integer tier) {
    }

    public record InsurerDto(Long id, String nameAr, String nameEn, String color) {
    }

    public record RfqClassRequest(
            Long id,
            @NotBlank String name,
            @NotNull BenefitSpec benefits,
            @NotNull List<Long> hospitalIds,
            @Min(0) int employees,
            @Min(0) int spouses,
            @Min(0) int children,
            @Min(0) int seniors) {
    }

    public record RfqRequest(
            String title,
            String sector,
            String city,
            LocalDate policyStart,
            LocalDate deadline,
            String notes,
            String claimsFileName,
            LocalDate claimsFrom,
            LocalDate claimsTo,
            String censusReview,
            @NotEmpty @Valid List<RfqClassRequest> classes) {
    }

    public record RfqClassDto(Long id, String name, BenefitSpec benefits, List<HospitalDto> hospitals,
                              int employees, int spouses, int children, int seniors, int totalMembers,
                              Long pickedQuoteId) {
    }

    public record RfqDto(Long id, String reference, String title, RfqStatus status, int revision,
                         String companyName, String sector, String city,
                         LocalDate policyStart, LocalDate deadline, String notes,
                         String claimsFileName, LocalDate claimsFrom, LocalDate claimsTo, String censusReview,
                         Instant createdAt, Instant publishedAt,
                         List<RfqClassDto> classes, int totalMembers, int quotesCount,
                         Long awardedQuoteId, Boolean myQuoteSubmitted,
                         int pricingCount, Boolean pricingStarted,
                         LocalDate pricingDueOn, ClientReveal revealedClient,
                         int totalEmployees, long claimsMonths, boolean renewal) {
    }

    /** Shown to an insurer only after the client chose its offer, to complete the contract. */
    public record ClientReveal(String name, String crNumber, String contactName, String contactEmail) {
    }
}
