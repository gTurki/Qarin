package com.example.qarin.domain;

/** Platform roles. Price visibility rules are enforced per role in the service layer. */
public enum Role {
    /** Employer requesting quotes. Sees every price for its own requests only. */
    CLIENT,
    /** Insurance company. Sees open requests (benefits only) and its own quotes only. */
    INSURER,
    /** Insurance Authority. Sees aggregated market data. */
    REGULATOR
}
