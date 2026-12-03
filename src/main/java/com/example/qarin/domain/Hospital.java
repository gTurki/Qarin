package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Unified provider list. Every request and every quote refers to these rows, never to network names. */
@Entity
@Getter
@Setter
@NoArgsConstructor
public class Hospital {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nameEn;

    @Column(nullable = false)
    private String nameAr;

    @Column(nullable = false)
    private String city;

    /** HOSPITAL, MEDICAL_CENTER, CLINIC, DENTAL, OPTICAL. */
    private String type;

    /** 1 = premium tertiary ... 4 = basic. Used for heuristics only. */
    private Integer tier;
}
