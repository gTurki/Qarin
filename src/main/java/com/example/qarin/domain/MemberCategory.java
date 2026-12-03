package com.example.qarin.domain;

/** Census categories every insurer prices against, so all quotes share one basis. */
public enum MemberCategory {
    EMPLOYEE("موظف"),
    SPOUSE("زوج/زوجة"),
    CHILD("ابن/ابنة"),
    SENIOR("كبار السن (+65)");

    private final String labelAr;

    MemberCategory(String labelAr) {
        this.labelAr = labelAr;
    }

    public String getLabelAr() {
        return labelAr;
    }
}
