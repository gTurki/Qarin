package com.example.qarin.dto;

import com.example.qarin.domain.BenefitSpec;
import com.example.qarin.domain.QuoteStatus;
import com.example.qarin.dto.RfqDtos.HospitalDto;
import com.example.qarin.dto.RfqDtos.InsurerDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class QuoteDtos {
    private QuoteDtos() {
    }

    public record QuoteClassRequest(
            @NotNull Long rfqClassId,
            String insurerClassName,
            String networkName,
            @NotNull BenefitSpec benefits,
            @NotNull List<Long> hospitalIds,
            BigDecimal rateEmployee,
            BigDecimal rateSpouse,
            BigDecimal rateChild,
            BigDecimal rateSenior) {
    }

    public record QuoteRequest(Integer validityDays, String exclusions, String notes, String offerFileName,
                               @NotEmpty @Valid List<QuoteClassRequest> classes) {
    }

    public record QuoteClassDto(Long id, Long rfqClassId, String rfqClassName, String insurerClassName, String networkName,
                                BenefitSpec benefits, List<HospitalDto> hospitals,
                                BigDecimal rateEmployee, BigDecimal rateSpouse,
                                BigDecimal rateChild, BigDecimal rateSenior) {
    }

    public record QuoteDto(Long id, Long rfqId, String rfqReference, String rfqTitle, String companyName,
                           InsurerDto insurer, QuoteStatus status, Integer validityDays,
                           String exclusions, String notes, Instant submittedAt,
                           List<QuoteClassDto> classes, BigDecimal totalPremium,
                           int rfqRevision, int membersAtSubmit, int currentRevision, int currentMembers, boolean stale,
                           boolean negotiationRequested, String negotiationNote,
                           String offerFileName, String rfqStatus, int pickedClasses, int totalClasses) {
    }
}
