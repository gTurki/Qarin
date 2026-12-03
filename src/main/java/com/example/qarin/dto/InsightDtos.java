package com.example.qarin.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public final class InsightDtos {
    private InsightDtos() {
    }

    public record HospitalDemand(Long hospitalId, String nameAr, String nameEn, String city, long requests) {
    }

    /** Benefit levels across the market. Contains no prices, so insurers may see it. */
    public record MarketInsights(long totalRfqs, long openRfqs, long totalClasses, long totalMembers,
                                 Double avgAnnualLimit, Double avgDentalLimit, Double avgOpticalLimit,
                                 Double avgMaternityLimit, Double avgOpCopayPercent,
                                 Map<String, Long> roomTypeShare, double chronicCoveredPct,
                                 List<HospitalDemand> topHospitals) {
    }

    public record InsurerActivity(Long insurerId, String nameAr, long quotes, double avgCompliance) {
    }

    /** Regulator view: market insights plus aggregated pricing and compliance signals. */
    public record RegulatorOverview(MarketInsights market, long totalQuotes, long awardedRfqs,
                                    BigDecimal avgPremiumPerMember, double avgCompliance,
                                    long gapsCaughtBeforeContract, List<InsurerActivity> insurers) {
    }
}
