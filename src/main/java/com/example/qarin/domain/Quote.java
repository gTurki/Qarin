package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** An insurer's answer to one request. Visible to that insurer and to the requesting client only. */
@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"rfq_id", "insurer_id"}))
@Getter
@Setter
@NoArgsConstructor
public class Quote {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Rfq rfq;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Insurer insurer;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private QuoteStatus status = QuoteStatus.SUBMITTED;

    private Integer validityDays = 30;

    @Column(length = 2000)
    private String exclusions;

    @Column(length = 2000)
    private String notes;

    private Instant submittedAt = Instant.now();

    /** Request revision and member count this quote was priced on. */
    @Column(nullable = false, columnDefinition = "int default 1")
    private int rfqRevision = 1;
    @Column(nullable = false, columnDefinition = "int default 0")
    private int membersAtSubmit;

    /** The client asked this insurer to negotiate (cleared when the insurer resubmits). */
    private boolean negotiationRequested;

    /** The insurer's own offer document; the comparison fields are read from it. */
    private String offerFileName;
    @Column(length = 1000)
    private String negotiationNote;

    @OneToMany(mappedBy = "quote", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<QuoteClass> classes = new ArrayList<>();
}
