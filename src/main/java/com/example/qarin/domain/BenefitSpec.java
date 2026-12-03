package com.example.qarin.domain;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One standard set of benefits. The client states the requested values once;
 * each insurer answers with the values it actually offers, field by field.
 */
@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder(toBuilder = true)
public class BenefitSpec {
    /** Annual overall limit per person, SAR. */
    private Integer annualLimit;
    @Enumerated(EnumType.STRING)
    private RoomType roomType;
    /** Dental annual limit, SAR. */
    private Integer dentalLimit;
    /** Optical (frames and lenses) limit, SAR. */
    private Integer opticalLimit;
    /** Maternity limit, SAR. */
    private Integer maternityLimit;
    /** Outpatient co-payment percent. */
    private Integer opCopayPercent;
    /** Outpatient co-payment cap per visit, SAR. */
    private Integer opCopayCap;
    /** Pharmacy co-payment percent. */
    private Integer pharmacyCopayPercent;
    private Boolean chronicCovered;
    private Boolean preexistingCovered;
    /** Emergency cover outside KSA during travel. */
    private Boolean worldwideEmergency;
}
