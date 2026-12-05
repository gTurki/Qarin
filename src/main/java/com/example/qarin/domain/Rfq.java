package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** A single request for quotation, sent identically to every participating insurer. */
@Entity
@Getter
@Setter
@NoArgsConstructor
public class Rfq {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String reference;

    @Column(nullable = false)
    private String title;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private ClientCompany company;

    @ManyToOne(fetch = FetchType.LAZY)
    private User createdBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private RfqStatus status = RfqStatus.DRAFT;

    /** Starts at 1; every change after publishing makes a new revision, and older quotes are flagged. */
    @Column(nullable = false, columnDefinition = "int default 1")
    private int revision = 1;

    /** Claims-experience file attached by the client, and the period it covers. */
    private String claimsFileName;
    private LocalDate claimsFrom;
    private LocalDate claimsTo;

    /** Census file problems the client acknowledged or disputed instead of fixing, one per line; shown to insurers who price. */
    @Column(length = 4000)
    private String censusReview;

    private LocalDate policyStart;
    private LocalDate deadline;

    @Column(length = 2000)
    private String notes;

    private Instant createdAt = Instant.now();
    private Instant publishedAt;

    @OneToMany(mappedBy = "rfq", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<RfqClass> classes = new ArrayList<>();

    @OneToMany(mappedBy = "rfq", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Quote> quotes = new ArrayList<>();

    @OneToMany(mappedBy = "rfq", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PricingIntent> pricingIntents = new ArrayList<>();

    @ManyToOne(fetch = FetchType.LAZY)
    private Quote awardedQuote;
}
