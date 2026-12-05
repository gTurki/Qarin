package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.ComparisonDtos.*;
import com.example.qarin.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.util.*;
import java.util.function.Function;

/**
 * Builds the side-by-side comparison. Every quote is measured against the same request:
 * same hospitals, same benefits, same census. Any gap, however small, becomes a flag.
 */
@Service
public class ComparisonService {
    public static final BigDecimal VAT_RATE = new BigDecimal("0.15");

    private final RfqService rfqService;

    public ComparisonService(RfqService rfqService) {
        this.rfqService = rfqService;
    }

    @Transactional(readOnly = true)
    public Comparison forClient(CurrentUser me, Long rfqId) {
        return build(rfqService.owned(me, rfqId));
    }

    /** Package-visible so market statistics can reuse the same scoring. */
    Comparison build(Rfq rfq) {
        List<Quote> active = rfq.getQuotes().stream().filter(q -> q.getStatus() != QuoteStatus.WITHDRAWN).toList();
        List<QuoteComparison> rows = new ArrayList<>();
        for (Quote q : active) {
            rows.add(compare(rfq, q));
        }

        Map<Long, Integer> rankTotal = rank(rows, QuoteComparison::totalPremium);
        Map<Long, Integer> rankPerMember = rank(rows, QuoteComparison::perMember);
        List<QuoteComparison> ranked = rows.stream().map(r -> new QuoteComparison(
                r.quoteId(), r.insurer(), r.totalPremium(), r.vat(), r.totalWithVat(), r.requestedMembers(),
                r.coveredMembers(), r.perMember(), r.complianceScore(), r.redFlags(), r.orangeFlags(),
                rankTotal.get(r.quoteId()), rankPerMember.get(r.quoteId()), r.classes(), r.flags(),
                r.exclusions(), r.notes(), r.awarded(), r.rfqRevision(), r.membersAtSubmit(), r.stale(),
                r.negotiationRequested(), r.negotiationNote())).sorted(Comparator.comparing(QuoteComparison::rankByPerMember)).toList();

        Long cheapestTotal = ranked.stream().min(Comparator.comparing(QuoteComparison::totalPremium)).map(QuoteComparison::quoteId).orElse(null);
        Long cheapestPerMember = ranked.stream().min(Comparator.comparing(QuoteComparison::perMember)).map(QuoteComparison::quoteId).orElse(null);
        Long recommended = ranked.stream()
                .min(Comparator.comparing((QuoteComparison c) -> c.redFlags() > 0)
                        .thenComparing(c -> -c.complianceScore())
                        .thenComparing(QuoteComparison::perMember))
                .map(QuoteComparison::quoteId).orElse(null);

        return new Comparison(Mappers.rfq(rfq, null, true), ranked, cheapestTotal, cheapestPerMember, recommended,
                headline(ranked, cheapestTotal, recommended));
    }

    private QuoteComparison compare(Rfq rfq, Quote q) {
        Map<Long, QuoteClass> byClass = new HashMap<>();
        q.getClasses().forEach(qc -> byClass.put(qc.getRfqClass().getId(), qc));

        List<ClassComparison> classes = new ArrayList<>();
        List<Flag> flags = new ArrayList<>();
        int requirements = 0;
        int met = 0;
        int requested = 0;
        int covered = 0;
        BigDecimal total = BigDecimal.ZERO;

        for (RfqClass rc : rfq.getClasses()) {
            QuoteClass qc = byClass.get(rc.getId());
            requested += rc.totalMembers();
            if (qc == null) {
                flags.add(new Flag(Severity.RED, "CLASS", rc.getName(), "الفئة غير مسعّرة في هذا العرض"));
                requirements += 1;
                continue;
            }

            // Members: a category with people but no rate means fewer members are insured.
            int classCovered = 0;
            for (MemberCategory cat : MemberCategory.values()) {
                int n = rc.count(cat);
                if (n == 0) continue;
                requirements++;
                if (qc.rate(cat) != null) {
                    met++;
                    classCovered += n;
                } else {
                    flags.add(new Flag(Severity.RED, "MEMBERS", rc.getName(),
                            "لا يغطي فئة " + cat.getLabelAr() + " (" + n + " عضو) - العرض يبدو أرخص لأنه يؤمّن أعضاء أقل"));
                }
            }
            covered += classCovered;

            // Hospitals: compared one by one, never by network name.
            Set<Long> offered = new HashSet<>();
            qc.getHospitals().forEach(h -> offered.add(h.getId()));
            List<HospitalCell> hospitalCells = new ArrayList<>();
            for (Hospital h : sorted(rc.getHospitals())) {
                boolean in = offered.contains(h.getId());
                requirements++;
                if (in) {
                    met++;
                } else {
                    flags.add(new Flag(Severity.RED, "HOSPITAL", rc.getName(), "مستشفى غير مشمول: " + h.getNameAr()));
                }
                hospitalCells.add(new HospitalCell(h.getId(), h.getNameAr(), h.getNameEn(), h.getCity(), true, in));
            }
            Set<Long> requestedIds = new HashSet<>();
            rc.getHospitals().forEach(h -> requestedIds.add(h.getId()));
            List<Hospital> extras = sorted(qc.getHospitals()).stream().filter(h -> !requestedIds.contains(h.getId())).toList();
            extras.forEach(h -> hospitalCells.add(new HospitalCell(h.getId(), h.getNameAr(), h.getNameEn(), h.getCity(), false, true)));
            if (!extras.isEmpty()) {
                flags.add(new Flag(Severity.GREEN, "HOSPITAL", rc.getName(), "يشمل " + extras.size() + " مستشفى إضافي غير مطلوب"));
            }

            // Benefits: field by field.
            List<BenefitCell> cells = benefits(rc.getBenefits(), qc.getBenefits());
            for (BenefitCell cell : cells) {
                if (cell.requested().equals("—")) continue;
                requirements++;
                if (cell.status() == CellStatus.MATCH || cell.status() == CellStatus.BETTER) {
                    met++;
                } else {
                    boolean copay = cell.key().toLowerCase().contains("copay");
                    flags.add(new Flag(copay ? Severity.ORANGE : Severity.RED, "BENEFIT", rc.getName(),
                            cell.labelAr() + ": المطلوب " + cell.requested() + " والمعروض " + cell.offered()));
                }
            }

            BigDecimal premium = Mappers.premium(qc);
            total = total.add(premium);
            classes.add(new ClassComparison(rc.getId(), rc.getName(), qc.getInsurerClassName(), qc.getNetworkName(), premium,
                    rc.totalMembers(), classCovered, cells, hospitalCells,
                    rc.getPickedQuote() != null && rc.getPickedQuote().getId().equals(q.getId())));
        }

        boolean stale = Mappers.isStale(q);
        if (stale) {
            flags.add(new Flag(Severity.ORANGE, "REVISION", null, "العرض مبني على نسخة " + q.getRfqRevision()
                    + " من الطلب" + (q.getMembersAtSubmit() > 0 ? " (" + q.getMembersAtSubmit() + " عضو)" : "") + "، والطلب الحالي نسخة " + rfq.getRevision()
                    + " (" + Mappers.members(rfq) + " عضو). الأسعار ممكن تتغير."));
        }
        if (q.getExclusions() != null) {
            flags.add(new Flag(Severity.ORANGE, "EXCLUSION", null, "استثناءات معلنة: " + q.getExclusions()));
        }

        BigDecimal vat = total.multiply(VAT_RATE).setScale(2, RoundingMode.HALF_UP);
        BigDecimal perMember = covered == 0 ? BigDecimal.ZERO : total.divide(BigDecimal.valueOf(covered), 2, RoundingMode.HALF_UP);
        int score = requirements == 0 ? 100 : (int) Math.round(met * 100.0 / requirements);
        int red = (int) flags.stream().filter(f -> f.severity() == Severity.RED).count();
        int orange = (int) flags.stream().filter(f -> f.severity() == Severity.ORANGE).count();
        flags.sort(Comparator.comparing(Flag::severity));
        boolean awarded = rfq.getAwardedQuote() != null && rfq.getAwardedQuote().getId().equals(q.getId());

        return new QuoteComparison(q.getId(), Mappers.insurer(q.getInsurer()), total.setScale(2, RoundingMode.HALF_UP),
                vat, total.add(vat).setScale(2, RoundingMode.HALF_UP), requested, covered, perMember,
                score, red, orange, 0, 0, classes, flags, q.getExclusions(), q.getNotes(), awarded,
                q.getRfqRevision(), q.getMembersAtSubmit(), stale,
                q.isNegotiationRequested(), q.getNegotiationNote());
    }

    static List<BenefitCell> benefits(BenefitSpec want, BenefitSpec got) {
        List<BenefitCell> cells = new ArrayList<>();
        cells.add(higher("annualLimit", "الحد السنوي", want.getAnnualLimit(), got.getAnnualLimit()));
        cells.add(room(want.getRoomType(), got.getRoomType()));
        cells.add(higher("dentalLimit", "حد الأسنان", want.getDentalLimit(), got.getDentalLimit()));
        cells.add(higher("opticalLimit", "حد النظارات", want.getOpticalLimit(), got.getOpticalLimit()));
        cells.add(higher("maternityLimit", "حد الولادة", want.getMaternityLimit(), got.getMaternityLimit()));
        cells.add(lower("opCopayPercent", "نسبة التحمل - العيادات", want.getOpCopayPercent(), got.getOpCopayPercent(), "%"));
        cells.add(lower("opCopayCap", "سقف التحمل للزيارة", want.getOpCopayCap(), got.getOpCopayCap(), " ريال"));
        cells.add(lower("pharmacyCopayPercent", "نسبة التحمل - الأدوية", want.getPharmacyCopayPercent(), got.getPharmacyCopayPercent(), "%"));
        cells.add(flag("chronicCovered", "الأمراض المزمنة", want.getChronicCovered(), got.getChronicCovered()));
        cells.add(flag("preexistingCovered", "الأمراض السابقة", want.getPreexistingCovered(), got.getPreexistingCovered()));
        cells.add(flag("worldwideEmergency", "الطوارئ خارج المملكة", want.getWorldwideEmergency(), got.getWorldwideEmergency()));
        return cells;
    }

    private static BenefitCell higher(String key, String label, Integer want, Integer got) {
        return numeric(key, label, want, got, true, " ريال");
    }

    private static BenefitCell lower(String key, String label, Integer want, Integer got, String unit) {
        return numeric(key, label, want, got, false, unit);
    }

    private static BenefitCell numeric(String key, String label, Integer want, Integer got, boolean higherIsBetter, String unit) {
        String w = want == null ? "—" : money(want) + unit;
        String g = got == null ? "غير مذكور" : money(got) + unit;
        CellStatus s;
        if (want == null) s = CellStatus.MATCH;
        else if (got == null) s = CellStatus.MISSING;
        else if (got.equals(want)) s = CellStatus.MATCH;
        else s = (got > want) == higherIsBetter ? CellStatus.BETTER : CellStatus.WORSE;
        return new BenefitCell(key, label, w, g, s);
    }

    private static BenefitCell room(RoomType want, RoomType got) {
        String w = want == null ? "—" : want.getLabelAr();
        String g = got == null ? "غير مذكور" : got.getLabelAr();
        CellStatus s;
        if (want == null) s = CellStatus.MATCH;
        else if (got == null) s = CellStatus.MISSING;
        else if (got == want) s = CellStatus.MATCH;
        else s = got.ordinal() > want.ordinal() ? CellStatus.BETTER : CellStatus.WORSE;
        return new BenefitCell("roomType", "نوع الغرفة", w, g, s);
    }

    private static BenefitCell flag(String key, String label, Boolean want, Boolean got) {
        String g = got == null ? "غير مذكور" : (got ? "مشمول" : "غير مشمول");
        if (!Boolean.TRUE.equals(want)) {
            // Not requested: cannot be a gap, only a bonus.
            return new BenefitCell(key, label, "—", g, Boolean.TRUE.equals(got) ? CellStatus.BETTER : CellStatus.MATCH);
        }
        CellStatus s = got == null ? CellStatus.MISSING : (got ? CellStatus.MATCH : CellStatus.WORSE);
        return new BenefitCell(key, label, "مشمول", g, s);
    }

    private static String headline(List<QuoteComparison> rows, Long cheapestTotal, Long recommended) {
        if (rows.isEmpty()) {
            return "لم تصل عروض بعد";
        }
        QuoteComparison cheap = rows.stream().filter(r -> r.quoteId().equals(cheapestTotal)).findFirst().orElseThrow();
        QuoteComparison rec = rows.stream().filter(r -> r.quoteId().equals(recommended)).findFirst().orElseThrow();
        if (cheap.redFlags() > 0 && !cheap.quoteId().equals(rec.quoteId())) {
            Flag first = cheap.flags().stream().filter(f -> f.severity() == Severity.RED).findFirst().orElseThrow();
            return "العرض الأرخص بالإجمالي (" + cheap.insurer().nameAr() + ") يتضمن " + cheap.redFlags()
                    + " نقص جوهري، أبرزها: " + first.messageAr() + ". العرض الموصى به: " + rec.insurer().nameAr()
                    + " بتكلفة " + money(rec.perMember().setScale(0, RoundingMode.HALF_UP).intValue()) + " ريال للعضو.";
        }
        return "العرض الموصى به: " + rec.insurer().nameAr() + " - مطابقة " + rec.complianceScore()
                + "% وتكلفة " + money(rec.perMember().setScale(0, RoundingMode.HALF_UP).intValue()) + " ريال للعضو.";
    }

    private static <T extends Comparable<T>> Map<Long, Integer> rank(List<QuoteComparison> rows, Function<QuoteComparison, T> key) {
        List<QuoteComparison> sorted = rows.stream().sorted(Comparator.comparing(key)).toList();
        Map<Long, Integer> ranks = new HashMap<>();
        for (int i = 0; i < sorted.size(); i++) {
            ranks.put(sorted.get(i).quoteId(), i + 1);
        }
        return ranks;
    }

    private static List<Hospital> sorted(Collection<Hospital> hs) {
        return hs.stream().sorted(Comparator.comparing(Hospital::getId)).toList();
    }

    static String money(int v) {
        return NumberFormat.getIntegerInstance(Locale.US).format(v);
    }
}
