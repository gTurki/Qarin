package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.LinkedHashSet;
import java.util.Set;

/** An insurer's offer for one requested class: its own network label, offered benefits, hospitals and rates. */
@Entity
@Getter
@Setter
@NoArgsConstructor
public class QuoteClass {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Quote quote;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private RfqClass rfqClass;

    /** The insurer's own network name, e.g. "NW5" or "Net 1". Shown for reference only. */
    private String networkName;

    /** The insurer's own class name, e.g. "Gold VIP". */
    private String insurerClassName;

    @Embedded
    private BenefitSpec benefits = new BenefitSpec();

    @ManyToMany
    @JoinTable(name = "quote_class_hospital")
    private Set<Hospital> hospitals = new LinkedHashSet<>();

    /** Annual rate per member, SAR excluding VAT. Null = category not covered. */
    private BigDecimal rateEmployee;
    private BigDecimal rateSpouse;
    private BigDecimal rateChild;
    private BigDecimal rateSenior;

    public BigDecimal rate(MemberCategory category) {
        return switch (category) {
            case EMPLOYEE -> rateEmployee;
            case SPOUSE -> rateSpouse;
            case CHILD -> rateChild;
            case SENIOR -> rateSenior;
        };
    }
}
