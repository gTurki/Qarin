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
import java.util.HashSet;
import java.util.List;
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
        if (r.getStatus() != RfqStatus.DRAFT) {
            throw ApiException.badRequest("لا يمكن تعديل الطلب بعد إرساله لشركات التأمين");
        }
        r.getClasses().clear();
        rfqs.flush();
        apply(r, req);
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
        r.setAwardedQuote(winner);
        r.setStatus(RfqStatus.AWARDED);
        return Mappers.rfq(r, null, true);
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
        int pos = 0;
        for (RfqClassRequest cr : req.classes()) {
            RfqClass c = new RfqClass();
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
            r.getClasses().add(c);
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
