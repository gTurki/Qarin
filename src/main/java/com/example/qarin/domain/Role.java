package com.example.qarin.domain;

/** Platform roles. Price visibility rules are enforced per role in the service layer. */
public enum Role {
    /** Employer requesting quotes. Sees every price for its own requests only. */
    CLIENT,
    /** Insurance company. Sees open requests (benefits only) and its own quotes only. */
    INSURER,
    /** Platform administrator (Qarin team): provisions accounts, oversees requests and the market. */
    ADMIN
}
