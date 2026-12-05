package com.example.qarin.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Column(nullable = false)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    /** Set for CLIENT users. */
    @ManyToOne(fetch = FetchType.LAZY)
    private ClientCompany company;

    /** Set for INSURER users. */
    @ManyToOne(fetch = FetchType.LAZY)
    private Insurer insurer;

    /** Suspended accounts cannot sign in; null means active (rows created before the column existed). */
    private Boolean active = true;

    /** Set when an admin issues a temporary password; cleared when the user changes it. */
    private Boolean mustChangePassword = false;

    private java.time.Instant createdAt = java.time.Instant.now();
    private java.time.Instant lastLoginAt;

    public boolean isEnabled() {
        return !Boolean.FALSE.equals(active);
    }
}
