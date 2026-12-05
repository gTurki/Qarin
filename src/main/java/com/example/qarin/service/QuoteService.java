package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.QuoteDtos.QuoteClassRequest;
import com.example.qarin.dto.QuoteDtos.QuoteDto;
import com.example.qarin.dto.QuoteDtos.QuoteRequest;
import com.example.qarin.dto.RfqDtos.RfqDto;
import com.example.qarin.repo.HospitalRepository;
import com.example.qarin.repo.PricingIntentRepository;
import com.example.qarin.repo.InsurerRepository;
import com.example.qarin.repo.QuoteRepository;
import com.example.qarin.repo.RfqRepository;
import com.example.qarin.security.CurrentUser;
import com.example.qarin.web.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Insurer side. An insurer sees open requests (benefits, hospitals, census) and its own quotes only;
 * never another insurer's price.
 */
@Service
public class QuoteService {
    private final RfqRepository rfqs;
    private final QuoteRepository quotes;
    private final InsurerRepository insurers;
    private final HospitalRepository hospitals;

    private final PricingIntentRepository intents;
    private final com.example.qarin.repo.UserRepository users;

    public QuoteService(RfqRepository rfqs, QuoteRepository quotes, InsurerRepository insurers, HospitalRepository hospitals,
                        PricingIntentRepository intents, com.example.qarin.repo.UserRepository users) {
        this.intents = intents;
        this.users = users;
        this.rfqs = rfqs;
        this.quotes = quotes;
        this.insurers = insurers;
        this.hospitals = hospitals;
    }

    @Transactional(readOnly = true)
    public List<RfqDto> marketplace(CurrentUser me) {
        Long insurerId = requireInsurer(me);
        // Requests this insurer already priced move to its offers dashboard.
        Set<Long> quoted = quotes.findByInsurerIdOrderBySubmittedAtDesc(insurerId).stream()
                .filter(q -> q.getStatus() != QuoteStatus.WITHDRAWN)
                .map(q -> q.getRfq().getId()).collect(Collectors.toSet());
        return rfqs.findByStatusInOrderByPublishedAtDesc(List.of(RfqStatus.OPEN)).stream()
                .filter(r -> !quoted.contains(r.getId()))
                .map(r -> Mappers.rfqForInsurer(r, insurerId)).toList();
    }

    @Transactional(readOnly = true)
    public RfqDto rfq(CurrentUser me, Long rfqId) {
        Long insurerId = requireInsurer(me);
        Rfq r = visibleRfq(rfqId, insurerId);
        return Mappers.rfqForInsurer(r, insurerId, revealFor(r, insurerId));
    }

    /** The client's identity and contact, only once the client chose this insurer's offer. */
    private com.example.qarin.dto.RfqDtos.ClientReveal revealFor(Rfq r, Long insurerId) {
        if (!Mappers.chosen(r, insurerId)) {
            return null;
        }
        ClientCompany c = r.getCompany();
        User contact = r.getCreatedBy() != null ? r.getCreatedBy() : users.findAll().stream()
                .filter(u -> u.getCompany() != null && u.getCompany().getId().equals(c.getId())).findFirst().orElse(null);
        return new com.example.qarin.dto.RfqDtos.ClientReveal(c.getName(), c.getCrNumber(),
                contact == null ? null : contact.getFullName(), contact == null ? null : contact.getEmail());
    }

    /** The insurer chose to price this request: unlocks census and claims, and the client sees it is being priced. */
    @Transactional
    public RfqDto startPricing(CurrentUser me, Long rfqId) {
        Long insurerId = requireInsurer(me);
        Rfq r = visibleRfq(rfqId, insurerId);
        if (r.getStatus() != RfqStatus.OPEN) {
            throw ApiException.badRequest("الطلب مغلق ولا يقبل عروضاً");
        }
        if (intents.findByRfqIdAndInsurerId(rfqId, insurerId).isEmpty()) {
            PricingIntent p = new PricingIntent();
            p.setRfq(r);
            p.setInsurer(insurers.getReferenceById(insurerId));
            p.setStartedAt(Instant.now());
            r.getPricingIntents().add(p);
        }
        return Mappers.rfqForInsurer(r, insurerId);
    }

    /** Requests this insurer is pricing but has not sent an offer for. */
    @Transactional(readOnly = true)
    public List<RfqDto> pricing(CurrentUser me) {
        Long insurerId = requireInsurer(me);
        return rfqs.findByStatusInOrderByPublishedAtDesc(List.of(RfqStatus.OPEN)).stream()
                .map(r -> Mappers.rfqForInsurer(r, insurerId))
                .filter(d -> Boolean.TRUE.equals(d.pricingStarted()) && !Boolean.TRUE.equals(d.myQuoteSubmitted())).toList();
    }

    /** Claims history, only after the insurer started pricing. */
    @Transactional(readOnly = true)
    public com.example.qarin.web.ClaimsController.ClaimsSummary claims(CurrentUser me, Long rfqId) {
        Long insurerId = requireInsurer(me);
        Rfq r = visibleRfq(rfqId, insurerId);
        if (!Boolean.TRUE.equals(Mappers.rfqForInsurer(r, insurerId).pricingStarted())) {
            throw ApiException.forbidden();
        }
        return com.example.qarin.web.ClaimsController.demo(r.getClaimsFileName(), r.getClaimsFrom(), r.getClaimsTo(), r.getPolicyStart(), Mappers.members(r));
    }

    @Transactional(readOnly = true)
    public List<QuoteDto> myQuotes(CurrentUser me) {
        return quotes.findByInsurerIdOrderBySubmittedAtDesc(requireInsurer(me)).stream().map(Mappers::quote).toList();
    }

    @Transactional(readOnly = true)
    public QuoteDto myQuoteFor(CurrentUser me, Long rfqId) {
        return quotes.findByRfqIdAndInsurerId(rfqId, requireInsurer(me)).map(Mappers::quote)
                .orElseThrow(() -> ApiException.notFound("العرض"));
    }

    /** Creates the insurer's quote, or replaces it while the request is still open. */
    @Transactional
    public QuoteDto submit(CurrentUser me, Long rfqId, QuoteRequest req) {
        Long insurerId = requireInsurer(me);
        Rfq r = rfqs.findById(rfqId).orElseThrow(() -> ApiException.notFound("الطلب"));
        if (r.getStatus() != RfqStatus.OPEN) {
            throw ApiException.badRequest("الطلب مغلق ولا يقبل عروضاً");
        }
        Map<Long, RfqClass> classes = r.getClasses().stream().collect(Collectors.toMap(RfqClass::getId, Function.identity()));
        if (req.classes().size() != classes.size()
                || !req.classes().stream().map(QuoteClassRequest::rfqClassId).collect(Collectors.toSet()).equals(classes.keySet())) {
            throw ApiException.badRequest("يجب تسعير جميع فئات الطلب");
        }

        Quote q = quotes.findByRfqIdAndInsurerId(rfqId, insurerId).orElseGet(() -> {
            Quote n = new Quote();
            n.setRfq(r);
            n.setInsurer(insurers.getReferenceById(insurerId));
            return n;
        });
        q.getClasses().clear();
        q.setStatus(QuoteStatus.SUBMITTED);
        q.setValidityDays(req.validityDays() == null ? 30 : req.validityDays());
        q.setExclusions(blankToNull(req.exclusions()));
        q.setNotes(blankToNull(req.notes()));
        q.setSubmittedAt(Instant.now());
        q.setRfqRevision(r.getRevision());
        q.setMembersAtSubmit(Mappers.members(r));
        q.setNegotiationRequested(false);
        if (req.offerFileName() != null && !req.offerFileName().isBlank()) q.setOfferFileName(req.offerFileName().trim());
        if (intents.findByRfqIdAndInsurerId(rfqId, insurerId).isEmpty()) {
            PricingIntent p = new PricingIntent();
            p.setRfq(r);
            p.setInsurer(insurers.getReferenceById(insurerId));
            p.setStartedAt(Instant.now());
            r.getPricingIntents().add(p);
        }
        if (q.getId() != null) {
            quotes.saveAndFlush(q);
        }

        for (QuoteClassRequest cr : req.classes()) {
            QuoteClass qc = new QuoteClass();
            qc.setQuote(q);
            qc.setRfqClass(classes.get(cr.rfqClassId()));
            qc.setNetworkName(cr.networkName());
            qc.setInsurerClassName(blankToNull(cr.insurerClassName()));
            qc.setBenefits(cr.benefits());
            qc.setHospitals(new HashSet<>(hospitals.findAllById(cr.hospitalIds())));
            qc.setRateEmployee(positive(cr.rateEmployee()));
            qc.setRateSpouse(positive(cr.rateSpouse()));
            qc.setRateChild(positive(cr.rateChild()));
            qc.setRateSenior(positive(cr.rateSenior()));
            q.getClasses().add(qc);
        }
        return Mappers.quote(quotes.save(q));
    }

    @Transactional
    public QuoteDto withdraw(CurrentUser me, Long rfqId) {
        Quote q = quotes.findByRfqIdAndInsurerId(rfqId, requireInsurer(me)).orElseThrow(() -> ApiException.notFound("العرض"));
        if (q.getRfq().getStatus() != RfqStatus.OPEN) {
            throw ApiException.badRequest("لا يمكن سحب العرض بعد إغلاق الطلب");
        }
        q.setStatus(QuoteStatus.WITHDRAWN);
        return Mappers.quote(q);
    }

    /** Open requests are visible to all insurers; closed ones only to insurers that quoted. */
    public Rfq visibleRfq(Long rfqId, Long insurerId) {
        Rfq r = rfqs.findById(rfqId).orElseThrow(() -> ApiException.notFound("الطلب"));
        boolean quoted = quotes.findByRfqIdAndInsurerId(rfqId, insurerId).isPresent();
        if (r.getStatus() == RfqStatus.DRAFT || (r.getStatus() != RfqStatus.OPEN && !quoted)) {
            throw ApiException.forbidden();
        }
        return r;
    }

    public static Long requireInsurer(CurrentUser me) {
        if (me.insurerId() == null) {
            throw ApiException.forbidden();
        }
        return me.insurerId();
    }

    private static BigDecimal positive(BigDecimal v) {
        return v == null || v.signum() <= 0 ? null : v;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
