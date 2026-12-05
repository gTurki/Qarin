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
        // Demo report: 30 months, full 2024 and 2025 plus the first half of 2026.
        return demo(name, DEMO_FROM, DEMO_TO, LocalDate.of(LocalDate.now().getYear() + 1, 1, 1), 298);
    }

    public static final LocalDate DEMO_FROM = LocalDate.of(2024, 1, 1);
    public static final LocalDate DEMO_TO = LocalDate.of(2026, 6, 30);

    /** Fixed demo extraction (the prototype does not parse the report). */
    public static ClaimsSummary demo(String name, LocalDate from, LocalDate to, LocalDate policyStart, int members) {
        long months = from == null || to == null ? 0 : java.time.temporal.ChronoUnit.MONTHS.between(from, to.plusDays(1));
        // One row per calendar year of the claims period; a partial year shows how many months it covers,
        // so the rows always add up to the period (e.g. Jun 2024 to Nov 2026 = 7 + 12 + 11 = 30 months).
        List<ClaimsYear> years = new java.util.ArrayList<>();
        if (from != null && to != null) {
            for (int y = from.getYear(); y <= to.getYear(); y++) {
                int first = y == from.getYear() ? from.getMonthValue() : 1;
                int last = y == to.getYear() ? to.getMonthValue() : 12;
                int n = last - first + 1;
                int premium = (int) Math.round(annualPremium(y) * n / 12.0 / 1000.0) * 1000;
                int loss = lossRatio(y);
                String label = n == 12 ? String.valueOf(y) : y + " (" + monthsAr(n) + ")";
                years.add(new ClaimsYear(label, premium, (int) Math.round(premium * loss / 100.0 / 100.0) * 100, loss));
            }
        }
        ClaimsYear latest = years.isEmpty() ? new ClaimsYear("", 4_870_000, 3_912_400, 80) : years.get(years.size() - 1);
        return new ClaimsSummary(name, "النخيل للتأمين", from, to, months, policyStart, members,
                latest.claimsPaid(), latest.premium(), latest.lossRatioPercent(), years, true);
    }

    private static long annualPremium(int year) {
        return year <= 2024 ? 4_420_000 : year == 2025 ? 4_520_000 : 5_310_000;
    }

    private static int lossRatio(int year) {
        return year <= 2024 ? 69 : year == 2025 ? 82 : 80;
    }

    /** "شهر واحد"، "شهران"، "7 أشهر"، "11 شهرًا". */
    private static String monthsAr(int n) {
        return n == 1 ? "شهر واحد" : n == 2 ? "شهران" : n <= 10 ? n + " أشهر" : n + " شهرًا";
    }
}
