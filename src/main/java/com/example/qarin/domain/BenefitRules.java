package com.example.qarin.domain;

/**
 * Insurance Authority minimums for the unified health policy, the same for every client: the annual limit
 * per member is fixed at 1,000,000 SAR; maternity at least 15,000, dental at least 2,000, optical at least 400.
 */
public final class BenefitRules {
    public static final int ANNUAL_LIMIT = 1_000_000;
    public static final int MATERNITY_MIN = 15_000;
    public static final int DENTAL_MIN = 2_000;
    public static final int OPTICAL_MIN = 400;

    private BenefitRules() {
    }

    /** First rule the benefits break, as a message for the client, or null when they meet every minimum. */
    public static String violation(BenefitSpec b) {
        if (b == null) return "المنافع مطلوبة لكل فئة";
        if (b.getMaternityLimit() == null || b.getMaternityLimit() < MATERNITY_MIN) return "حد الولادة لا يقل عن 15,000 ريال";
        if (b.getDentalLimit() == null || b.getDentalLimit() < DENTAL_MIN) return "حد الأسنان لا يقل عن 2,000 ريال";
        if (b.getOpticalLimit() == null || b.getOpticalLimit() < OPTICAL_MIN) return "حد النظارات لا يقل عن 400 ريال";
        return null;
    }

    /** The annual limit is not a client choice; anything below a minimum is raised to it. */
    public static BenefitSpec normalize(BenefitSpec b) {
        if (b == null) return null;
        return b.toBuilder()
                .annualLimit(ANNUAL_LIMIT)
                .maternityLimit(Math.max(MATERNITY_MIN, b.getMaternityLimit() == null ? 0 : b.getMaternityLimit()))
                .dentalLimit(Math.max(DENTAL_MIN, b.getDentalLimit() == null ? 0 : b.getDentalLimit()))
                .opticalLimit(Math.max(OPTICAL_MIN, b.getOpticalLimit() == null ? 0 : b.getOpticalLimit()))
                .build();
    }
}
