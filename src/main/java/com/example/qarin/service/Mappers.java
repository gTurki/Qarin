package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.QuoteDtos.QuoteClassDto;
import com.example.qarin.dto.QuoteDtos.QuoteDto;
import com.example.qarin.dto.RfqDtos.*;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;

public final class Mappers {
    private Mappers() {
    }

    public static HospitalDto hospital(Hospital h) {
        return new HospitalDto(h.getId(), h.getNameEn(), h.getNameAr(), h.getCity(), h.getType(), h.getTier());
    }

    public static List<HospitalDto> hospitals(Collection<Hospital> hs) {
        return hs.stream().sorted(Comparator.comparing(Hospital::getId)).map(Mappers::hospital).toList();
    }

    public static InsurerDto insurer(Insurer i) {
        return new InsurerDto(i.getId(), i.getNameAr(), i.getNameEn(), i.getColor());
    }

    public static RfqClassDto rfqClass(RfqClass c) {
        return new RfqClassDto(c.getId(), c.getName(), c.getBenefits(), hospitals(c.getHospitals()),
                c.getEmployees(), c.getSpouses(), c.getChildren(), c.getSeniors(), c.totalMembers(),
                c.getPickedQuote() == null ? null : c.getPickedQuote().getId());
    }

    /** @param myQuoteSubmitted only set in the insurer view; null elsewhere. */
    public static RfqDto rfq(Rfq r, Boolean myQuoteSubmitted, boolean includeQuoteCount) {
        ClientCompany c = r.getCompany();
        int members = r.getClasses().stream().mapToInt(RfqClass::totalMembers).sum();
        return new RfqDto(r.getId(), r.getReference(), r.getTitle(), r.getStatus(), r.getRevision(),
                c.getName(), c.getSector(), c.getCity(),
                r.getPolicyStart(), r.getDeadline(), r.getNotes(),
                r.getClaimsFileName(), r.getClaimsFrom(), r.getClaimsTo(), r.getCensusReview(), r.getCreatedAt(), r.getPublishedAt(),
                r.getClasses().stream().map(Mappers::rfqClass).toList(), members,
                includeQuoteCount ? (int) r.getQuotes().stream().filter(q -> q.getStatus() != QuoteStatus.WITHDRAWN).count() : 0,
                r.getAwardedQuote() == null ? null : r.getAwardedQuote().getId(), myQuoteSubmitted,
                pricingNow(r), null);
    }

    /** Insurers that started pricing and have not sent an offer yet. */
    public static int pricingNow(Rfq r) {
        return (int) r.getPricingIntents().stream()
                .filter(p -> r.getQuotes().stream().noneMatch(q -> q.getInsurer().getId().equals(p.getInsurer().getId())
                        && q.getStatus() != QuoteStatus.WITHDRAWN))
                .count();
    }

    /** Clients stay anonymous to insurers, so all contact goes through the platform. */
    public static String anonymousClient(Rfq r) {
        String sector = r.getCompany().getSector();
        return "عميل" + (sector == null || sector.isBlank() ? "" : " · " + sector);
    }

    /**
     * The insurer's view of a request: no client name, and the census and claims history only after the
     * insurer chose to price it.
     */
    public static RfqDto rfqForInsurer(Rfq r, Long insurerId) {
        boolean quoted = r.getQuotes().stream().anyMatch(q -> q.getInsurer().getId().equals(insurerId) && q.getStatus() != QuoteStatus.WITHDRAWN);
        boolean started = quoted || r.getPricingIntents().stream().anyMatch(p -> p.getInsurer().getId().equals(insurerId));
        ClientCompany c = r.getCompany();
        List<RfqClassDto> classes = r.getClasses().stream().map(x -> started
                ? new RfqClassDto(x.getId(), x.getName(), x.getBenefits(), hospitals(x.getHospitals()),
                        x.getEmployees(), x.getSpouses(), x.getChildren(), x.getSeniors(), x.totalMembers(), null)
                : new RfqClassDto(x.getId(), x.getName(), x.getBenefits(), hospitals(x.getHospitals()),
                        0, 0, 0, 0, x.totalMembers(), null)).toList();
        return new RfqDto(r.getId(), r.getReference(), r.getTitle(), r.getStatus(), r.getRevision(),
                anonymousClient(r), c.getSector(), c.getCity(),
                r.getPolicyStart(), r.getDeadline(), null,
                started ? r.getClaimsFileName() : null, started ? r.getClaimsFrom() : null, started ? r.getClaimsTo() : null,
                started ? r.getCensusReview() : null,
                r.getCreatedAt(), r.getPublishedAt(), classes, members(r), 0, null, quoted, 0, started);
    }

    public static QuoteDto quote(Quote q) {
        Rfq r = q.getRfq();
        List<QuoteClassDto> classes = q.getClasses().stream().map(qc -> new QuoteClassDto(
                qc.getId(), qc.getRfqClass().getId(), qc.getRfqClass().getName(), qc.getInsurerClassName(), qc.getNetworkName(),
                qc.getBenefits(), hospitals(qc.getHospitals()),
                qc.getRateEmployee(), qc.getRateSpouse(), qc.getRateChild(), qc.getRateSenior())).toList();
        int picked = (int) r.getClasses().stream().filter(c -> c.getPickedQuote() != null && c.getPickedQuote().getId().equals(q.getId())).count();
        return new QuoteDto(q.getId(), r.getId(), r.getReference(), r.getTitle(), anonymousClient(r),
                insurer(q.getInsurer()), q.getStatus(), q.getValidityDays(), q.getExclusions(), q.getNotes(),
                q.getSubmittedAt(), classes, premium(q),
                q.getRfqRevision(), q.getMembersAtSubmit(), r.getRevision(), members(r), isStale(q),
                q.isNegotiationRequested(), q.getNegotiationNote(),
                q.getOfferFileName(), r.getStatus().name(), picked, r.getClasses().size());
    }

    public static int members(Rfq r) {
        return r.getClasses().stream().mapToInt(RfqClass::totalMembers).sum();
    }

    /** A quote is stale when the client changed the request after the insurer priced it. */
    public static boolean isStale(Quote q) {
        return q.getRfqRevision() < q.getRfq().getRevision();
    }

    /** Annual premium excluding VAT for the members the quote actually prices. */
    public static BigDecimal premium(Quote q) {
        BigDecimal total = BigDecimal.ZERO;
        for (QuoteClass qc : q.getClasses()) {
            total = total.add(premium(qc));
        }
        return total;
    }

    public static BigDecimal premium(QuoteClass qc) {
        BigDecimal total = BigDecimal.ZERO;
        for (MemberCategory cat : MemberCategory.values()) {
            BigDecimal rate = qc.rate(cat);
            int count = qc.getRfqClass().count(cat);
            if (rate != null && count > 0) {
                total = total.add(rate.multiply(BigDecimal.valueOf(count)));
            }
        }
        return total;
    }
}
