package com.example.qarin.dto;

import com.example.qarin.dto.RfqDtos.InsurerDto;
import com.example.qarin.dto.RfqDtos.RfqDto;

import java.math.BigDecimal;
import java.util.List;

public final class ComparisonDtos {
    private ComparisonDtos() {
    }

    public enum Severity { RED, ORANGE, GREEN }

    public enum CellStatus { MATCH, BETTER, WORSE, MISSING }

    public record Flag(Severity severity, String category, String className, String messageAr) {
    }

    public record BenefitCell(String key, String labelAr, String requested, String offered, CellStatus status) {
    }

    public record HospitalCell(Long hospitalId, String nameAr, String nameEn, String city,
                               boolean requested, boolean included) {
    }

    public record ClassComparison(Long rfqClassId, String className, String insurerClassName, String networkName,
                                  BigDecimal premium, int requestedMembers, int coveredMembers,
                                  List<BenefitCell> benefits, List<HospitalCell> hospitals,
                                  boolean picked) {
    }

    public record QuoteComparison(Long quoteId, InsurerDto insurer,
                                  BigDecimal totalPremium, BigDecimal vat, BigDecimal totalWithVat,
                                  int requestedMembers, int coveredMembers, BigDecimal perMember,
                                  int complianceScore, int redFlags, int orangeFlags,
                                  int rankByTotal, int rankByPerMember,
                                  List<ClassComparison> classes, List<Flag> flags,
                                  String exclusions, String notes, boolean awarded,
                                  int rfqRevision, int membersAtSubmit, boolean stale,
                                  boolean negotiationRequested, String negotiationNote) {
    }

    public record Comparison(RfqDto rfq, List<QuoteComparison> quotes,
                             Long cheapestTotalQuoteId, Long cheapestPerMemberQuoteId,
                             Long recommendedQuoteId, String headlineAr) {
    }
}
