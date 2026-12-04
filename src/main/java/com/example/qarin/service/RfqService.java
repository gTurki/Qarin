package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.RfqDtos.RfqClassRequest;
import com.example.qarin.dto.RfqDtos.RfqDto;
import com.example.qarin.dto.RfqDtos.RfqRequest;
import com.example.qarin.repo.ClientCompanyRepository;
import com.example.qarin.repo.HospitalRepository;
import com.example.qarin.repo.RfqRepository;
import com.example.qarin.repo.UserRepository;
import com.example.qarin.security.CurrentUser;
import com.example.qarin.web.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.Year;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/** Client side of a request: build it once, publish it to every insurer, award it. */
@Service
public class RfqService {
    private final RfqRepository rfqs;
    private final HospitalRepository hospitals;
    private final ClientCompanyRepository companies;
    private final UserRepository users;

    public RfqService(RfqRepository rfqs, HospitalRepository hospitals,
                      ClientCompanyRepository companies, UserRepository users) {
        this.rfqs = rfqs;
        this.hospitals = hospitals;
        this.companies = companies;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<RfqDto> listMine(CurrentUser me) {
        return rfqs.findByCompanyIdOrderByCreatedAtDesc(requireCompany(me)).stream()
                .map(r -> Mappers.rfq(r, null, true)).toList();
    }

    @Transactional(readOnly = true)
    public RfqDto get(CurrentUser me, Long id) {
        return Mappers.rfq(owned(me, id), null, true);
    }

    @Transactional
    public RfqDto create(CurrentUser me, RfqRequest req, boolean publish) {
        Long companyId = requireCompany(me);
        Rfq r = new Rfq();
        r.setCompany(companies.getReferenceById(companyId));
        r.setCreatedBy(users.getReferenceById(me.id()));
        r.setReference(newReference());
        apply(r, req);
        if (publish) {
            publish(r);
        }
        return Mappers.rfq(rfqs.save(r), null, true);
    }

    @Transactional
    public RfqDto update(CurrentUser me, Long id, RfqRequest req) {
        Rfq r = owned(me, id);
        if (r.getStatus() != RfqStatus.DRAFT && r.getStatus() != RfqStatus.OPEN) {
            throw ApiException.badRequest("لا يمكن تعديل الطلب بعد إغلاقه");
        }
        apply(r, req);
        if (r.getStatus() == RfqStatus.OPEN) {
            // Insurers see the new revision; quotes priced on an older one are flagged in the comparison.
            r.setRevision(r.getRevision() + 1);
        }
        return Mappers.rfq(r, null, true);
    }

    @Transactional
    public RfqDto publish(CurrentUser me, Long id) {
        Rfq r = owned(me, id);
        if (r.getStatus() != RfqStatus.DRAFT) {
            throw ApiException.badRequest("الطلب مرسل مسبقاً");
        }
        publish(r);
        return Mappers.rfq(r, null, true);
    }

    @Transactional
    public RfqDto close(CurrentUser me, Long id) {
        Rfq r = owned(me, id);
        if (r.getStatus() != RfqStatus.OPEN) {
            throw ApiException.badRequest("الطلب ليس مفتوحاً");
        }
        r.setStatus(RfqStatus.CLOSED);
        return Mappers.rfq(r, null, true);
    }

    @Transactional
    public RfqDto award(CurrentUser me, Long id, Long quoteId) {
        Rfq r = owned(me, id);
        if (r.getStatus() == RfqStatus.DRAFT || r.getStatus() == RfqStatus.AWARDED) {
            throw ApiException.badRequest("لا يمكن ترسية هذا الطلب");
        }
        Quote winner = r.getQuotes().stream().filter(q -> q.getId().equals(quoteId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("العرض"));
        for (Quote q : r.getQuotes()) {
            if (q.getStatus() == QuoteStatus.SUBMITTED) {
                q.setStatus(q == winner ? QuoteStatus.ACCEPTED : QuoteStatus.REJECTED);
            }
        }
        r.getClasses().forEach(c -> c.setPickedQuote(winner));
        r.setAwardedQuote(winner);
        r.setStatus(RfqStatus.AWARDED);
        return Mappers.rfq(r, null, true);
    }

    /** The client picks an insurer for one class. When every class has a pick the request is awarded. */
    @Transactional
    public RfqDto pick(CurrentUser me, Long id, Long classId, Long quoteId) {
        Rfq r = owned(me, id);
        if (r.getStatus() == RfqStatus.DRAFT) {
            throw ApiException.badRequest("الطلب مسودة");
        }
        RfqClass c = classOf(r, classId);
        Quote q = r.getQuotes().stream()
                .filter(x -> x.getId().equals(quoteId) && x.getStatus() != QuoteStatus.WITHDRAWN)
                .findFirst().orElseThrow(() -> ApiException.notFound("العرض"));
        c.setPickedQuote(q);
        settle(r);
        return Mappers.rfq(r, null, true);
    }

    @Transactional
    public RfqDto unpick(CurrentUser me, Long id, Long classId) {
        Rfq r = owned(me, id);
        classOf(r, classId).setPickedQuote(null);
        settle(r);
        return Mappers.rfq(r, null, true);
    }

    private static RfqClass classOf(Rfq r, Long classId) {
        return r.getClasses().stream().filter(x -> x.getId().equals(classId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("الفئة"));
    }

    /** Keeps the request status and each quote's outcome in line with the picks. */
    private static void settle(Rfq r) {
        boolean all = r.getClasses().stream().allMatch(c -> c.getPickedQuote() != null);
        Set<Quote> picked = new HashSet<>();
        r.getClasses().forEach(c -> {
            if (c.getPickedQuote() != null) picked.add(c.getPickedQuote());
        });
        for (Quote q : r.getQuotes()) {
            if (q.getStatus() == QuoteStatus.WITHDRAWN) continue;
            q.setStatus(!all ? QuoteStatus.SUBMITTED : picked.contains(q) ? QuoteStatus.ACCEPTED : QuoteStatus.REJECTED);
        }
        if (all) {
            r.setStatus(RfqStatus.AWARDED);
            r.setAwardedQuote(picked.size() == 1 ? picked.iterator().next() : null);
        } else if (r.getStatus() == RfqStatus.AWARDED) {
            r.setStatus(RfqStatus.CLOSED);
            r.setAwardedQuote(null);
        }
    }

    /** Loads a request and checks it belongs to the caller's company. */
    public Rfq owned(CurrentUser me, Long id) {
        Rfq r = rfqs.findById(id).orElseThrow(() -> ApiException.notFound("الطلب"));
        if (!r.getCompany().getId().equals(requireCompany(me))) {
            throw ApiException.forbidden();
        }
        return r;
    }

    private void publish(Rfq r) {
        r.setStatus(RfqStatus.OPEN);
        r.setPublishedAt(Instant.now());
    }

    private void apply(Rfq r, RfqRequest req) {
        r.setTitle(req.title());
        r.setPolicyStart(req.policyStart());
        r.setDeadline(req.deadline());
        r.setNotes(req.notes());
        if (r.getCompany() != null) {
            if (req.sector() != null && !req.sector().isBlank()) r.getCompany().setSector(req.sector().trim());
            if (req.city() != null && !req.city().isBlank()) r.getCompany().setCity(req.city().trim());
        }

        // Classes are updated in place because insurers' quotes point at them.
        Map<Long, RfqClass> existing = new HashMap<>();
        r.getClasses().forEach(c -> existing.put(c.getId(), c));
        Set<Long> kept = new HashSet<>();
        req.classes().forEach(cr -> {
            if (cr.id() != null && existing.containsKey(cr.id())) kept.add(cr.id());
        });
        for (RfqClass old : new ArrayList<>(r.getClasses())) {
            if (kept.contains(old.getId())) continue;
            boolean priced = r.getQuotes().stream()
                    .anyMatch(q -> q.getClasses().stream().anyMatch(qc -> qc.getRfqClass() == old));
            if (priced) {
                throw ApiException.badRequest("لا يمكن حذف الفئة " + old.getName() + " لأن شركات تأمين سعّرتها");
            }
            r.getClasses().remove(old);
        }

        int pos = 0;
        for (RfqClassRequest cr : req.classes()) {
            boolean known = cr.id() != null && existing.containsKey(cr.id());
            RfqClass c = known ? existing.get(cr.id()) : new RfqClass();
            c.setRfq(r);
            c.setPosition(pos++);
            c.setName(cr.name());
            c.setBenefits(cr.benefits());
            c.setHospitals(new HashSet<>(hospitals.findAllById(cr.hospitalIds())));
            if (c.getHospitals().isEmpty()) {
                throw ApiException.badRequest("اختر مستشفى واحداً على الأقل للفئة " + cr.name());
            }
            c.setEmployees(cr.employees());
            c.setSpouses(cr.spouses());
            c.setChildren(cr.children());
            c.setSeniors(cr.seniors());
            if (c.totalMembers() == 0) {
                throw ApiException.badRequest("أدخل عدد الأعضاء للفئة " + cr.name());
            }
            if (!known) {
                r.getClasses().add(c);
            }
        }
    }

    private static String newReference() {
        return "QRN-" + Year.now().getValue() + "-" + (10000 + ThreadLocalRandom.current().nextInt(90000));
    }

    private static Long requireCompany(CurrentUser me) {
        if (me.companyId() == null) {
            throw ApiException.forbidden();
        }
        return me.companyId();
    }
}
