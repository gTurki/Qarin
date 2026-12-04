package com.example.qarin.web;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;

/**
 * Claims-experience upload. The prototype returns a fixed extraction for the demo company; the production
 * version runs the same document agent used for offers, which reads the different claims-report layouts insurers use.
 */
@RestController
@RequestMapping("/api/client/claims")
public class ClaimsController {

    public record ClaimsYear(String label, int premium, int claimsPaid, int lossRatioPercent) {
    }

    public record ClaimsSummary(String fileName, String currentInsurer, LocalDate from, LocalDate to, long months,
                                LocalDate policyStart, int members, int claimsPaid, int premium, int lossRatioPercent,
                                List<ClaimsYear> years, boolean extractedByAi) {
    }

    @PostMapping(value = "/extract", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClaimsSummary extract(@RequestParam("file") MultipartFile file) {
        String name = file.getOriginalFilename() == null ? "claims.pdf" : file.getOriginalFilename();
        if (!name.toLowerCase().endsWith(".pdf")) {
            throw ApiException.badRequest("ارفعوا تقرير المطالبات بصيغة PDF");
        }
        // Current policy runs 1 Jan to 31 Dec; the renewal starts the day after it ends.
        LocalDate to = LocalDate.now().withDayOfMonth(1).minusDays(1);
        return demo(name, to.plusDays(1).minusMonths(30), to, LocalDate.of(LocalDate.now().getYear() + 1, 1, 1), 298);
    }

    /** Fixed demo extraction (the prototype does not parse the report). */
    public static ClaimsSummary demo(String name, LocalDate from, LocalDate to, LocalDate policyStart, int members) {
        long months = from == null || to == null ? 0 : java.time.temporal.ChronoUnit.MONTHS.between(from, to.plusDays(1));
        return new ClaimsSummary(name, "النخيل للتأمين", from, to, months, policyStart, members,
                3_912_400, 4_870_000, 80,
                List.of(new ClaimsYear("2024 (6 أشهر)", 2_210_000, 1_524_300, 69),
                        new ClaimsYear("2025", 4_520_000, 3_701_900, 82),
                        new ClaimsYear("2026 (11 شهر)", 4_870_000, 3_912_400, 80)),
                true);
    }
}
