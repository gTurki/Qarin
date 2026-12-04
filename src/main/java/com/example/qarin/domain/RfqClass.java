package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.LinkedHashSet;
import java.util.Set;

/** One benefit class of a request (e.g. "Managers", "Staff") with its requested benefits, hospitals and census. */
@Entity
@Getter
@Setter
@NoArgsConstructor
public class RfqClass {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Rfq rfq;

    @Column(nullable = false)
    private String name;

    private int position;

    @Embedded
    private BenefitSpec benefits = new BenefitSpec();

    @ManyToMany
    @JoinTable(name = "rfq_class_hospital")
    private Set<Hospital> hospitals = new LinkedHashSet<>();

    private int employees;
    private int spouses;
    private int children;
    private int seniors;

    /** The insurer the client picked for this class (classes can go to different insurers). */
    @ManyToOne(fetch = FetchType.LAZY)
    private Quote pickedQuote;

    public int count(MemberCategory category) {
        return switch (category) {
            case EMPLOYEE -> employees;
            case SPOUSE -> spouses;
            case CHILD -> children;
            case SENIOR -> seniors;
        };
    }

    public int totalMembers() {
        return employees + spouses + children + seniors;
    }
}
