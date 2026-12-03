package com.example.qarin.dto;

import java.math.BigDecimal;
import java.util.List;

public final class AiDtos {
    private AiDtos() {
    }

    public record ClassPriceSuggestion(Long rfqClassId, String className,
                                       BigDecimal rateEmployee, BigDecimal rateSpouse,
                                       BigDecimal rateChild, BigDecimal rateSenior) {
    }

    /** source = MODEL (team model service), HEURISTIC (built-in fallback). */
    public record PriceSuggestion(String source, List<ClassPriceSuggestion> classes, String explanationAr) {
    }

    /** source = MODEL, CLAUDE or RULES. */
    public record Summary(String source, String textAr) {
    }

    public record AiStatus(boolean modelServiceConfigured, boolean modelServiceReachable, boolean claudeEnabled) {
    }
}
