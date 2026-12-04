package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * An insurer chose to price a request. Pricing is optional; starting it unlocks the census and claims
 * history for that insurer and tells the client the insurer is working on an offer.
 */
@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"rfq_id", "insurer_id"}))
@Getter
@Setter
@NoArgsConstructor
public class PricingIntent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Rfq rfq;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Insurer insurer;

    private Instant startedAt;
}
