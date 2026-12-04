package com.example.qarin.domain;

/** Hospital room class, ordered from lowest to highest. */
public enum RoomType {
    WARD("جناح عام"),
    SHARED("غرفة مشتركة"),
    SEMI_PRIVATE("غرفة شبه خاصة"),
    PRIVATE("غرفة خاصة"),
    SUITE("جناح");

    private final String labelAr;

    RoomType(String labelAr) {
        this.labelAr = labelAr;
    }

    public String getLabelAr() {
        return labelAr;
    }
}
