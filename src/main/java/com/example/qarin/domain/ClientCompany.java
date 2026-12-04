package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
public class ClientCompany {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private String crNumber;
    private String sector;
    private String city;
    /** Founding date: decides how many months of claims history a request must carry. */
    private java.time.LocalDate foundedOn;
}
