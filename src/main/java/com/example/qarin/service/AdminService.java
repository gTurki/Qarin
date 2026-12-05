package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.AdminDtos.*;
import com.example.qarin.repo.ClientCompanyRepository;
import com.example.qarin.repo.InsurerRepository;
import com.example.qarin.repo.RfqRepository;
import com.example.qarin.repo.UserRepository;
import com.example.qarin.web.ApiException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/**
 * Qarin platform administration. There is no self sign-up: the admin provisions client and insurer
 * accounts with a temporary password, suspends or reactivates them, and oversees every request.
 */
@Service
public class AdminService {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final ClientCompanyRepository companies;
    private final InsurerRepository insurers;
    private final RfqRepository rfqs;
    private final PasswordEncoder encoder;

    public AdminService(UserRepository users, ClientCompanyRepository companies, InsurerRepository insurers,
                        RfqRepository rfqs, PasswordEncoder encoder) {
        this.users = users;
        this.companies = companies;
        this.insurers = insurers;
        this.rfqs = rfqs;
        this.encoder = encoder;
    }

    @Transactional(readOnly = true)
    public AdminStats stats() {
        List<User> all = users.findAll();
        List<Rfq> requests = rfqs.findAll();
        return new AdminStats(
                (int) companies.count(), (int) insurers.count(), all.size(),
                (int) all.stream().filter(u -> !u.isEnabled()).count(),
                (int) requests.stream().filter(r -> r.getStatus() == RfqStatus.OPEN).count(),
                requests.stream().mapToInt(r -> (int) r.getQuotes().stream().filter(q -> q.getStatus() != QuoteStatus.WITHDRAWN).count()).sum(),
                (int) all.stream().filter(u -> Boolean.TRUE.equals(u.getMustChangePassword())).count());
    }

    @Transactional(readOnly = true)
    public List<AdminUser> users() {
        return users.findAll().stream().sorted(Comparator.comparing(User::getId)).map(AdminService::toDto).toList();
    }

    @Transactional
    public IssuedPassword create(CreateUserRequest req) {
        String email = req.email().trim().toLowerCase();
        if (users.findByEmailIgnoreCase(email).isPresent()) {
            throw ApiException.badRequest("البريد مستخدم لحساب آخر");
        }
        User u = new User();
        u.setEmail(email);
        u.setFullName(req.fullName().trim());
        u.setRole(req.role());
        switch (req.role()) {
            case CLIENT -> u.setCompany(companyFor(req));
            case INSURER -> u.setInsurer(insurerFor(req));
            case ADMIN -> { }
        }
        String temp = temporaryPassword();
        u.setPasswordHash(encoder.encode(temp));
        u.setMustChangePassword(true);
        u.setActive(true);
        return new IssuedPassword(toDto(users.save(u)), temp);
    }

    @Transactional
    public IssuedPassword resetPassword(Long id) {
        User u = find(id);
        String temp = temporaryPassword();
        u.setPasswordHash(encoder.encode(temp));
        u.setMustChangePassword(true);
        return new IssuedPassword(toDto(u), temp);
    }

    @Transactional
    public AdminUser setActive(Long me, Long id, boolean active) {
        if (Objects.equals(me, id) && !active) {
            throw ApiException.badRequest("لا يمكن إيقاف حسابك الخاص");
        }
        User u = find(id);
        u.setActive(active);
        return toDto(u);
    }

    @Transactional(readOnly = true)
    public List<AdminCompany> companies() {
        List<User> all = users.findAll();
        List<Rfq> requests = rfqs.findAll();
        return companies.findAll().stream().map(c -> new AdminCompany(c.getId(), c.getName(), c.getCrNumber(), c.getSector(),
                c.getCity(), c.getFoundedOn(),
                (int) all.stream().filter(u -> u.getCompany() != null && u.getCompany().getId().equals(c.getId())).count(),
                (int) requests.stream().filter(r -> r.getCompany().getId().equals(c.getId())).count(),
                (int) requests.stream().filter(r -> r.getCompany().getId().equals(c.getId()) && r.getStatus() == RfqStatus.OPEN).count()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminInsurer> insurers() {
        List<User> all = users.findAll();
        List<Rfq> requests = rfqs.findAll();
        return insurers.findAll().stream().map(i -> {
            List<Quote> quotes = requests.stream().flatMap(r -> r.getQuotes().stream())
                    .filter(q -> q.getInsurer().getId().equals(i.getId()) && q.getStatus() != QuoteStatus.WITHDRAWN).toList();
            long won = requests.stream().filter(r -> (r.getAwardedQuote() != null && r.getAwardedQuote().getInsurer().getId().equals(i.getId()))
                    || r.getClasses().stream().anyMatch(c -> c.getPickedQuote() != null
                    && c.getPickedQuote().getInsurer().getId().equals(i.getId()))).count();
            long pricing = requests.stream().filter(r -> r.getStatus() == RfqStatus.OPEN)
                    .filter(r -> r.getPricingIntents().stream().anyMatch(p -> p.getInsurer().getId().equals(i.getId())))
                    .filter(r -> r.getQuotes().stream().noneMatch(q -> q.getInsurer().getId().equals(i.getId()) && q.getStatus() != QuoteStatus.WITHDRAWN))
                    .count();
            return new AdminInsurer(i.getId(), i.getNameAr(), i.getNameEn(), i.getColor(),
                    (int) all.stream().filter(u -> u.getInsurer() != null && u.getInsurer().getId().equals(i.getId())).count(),
                    quotes.size(), (int) won, (int) pricing);
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<AdminRfq> rfqs() {
        return rfqs.findAll().stream().sorted(Comparator.comparing(Rfq::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(AdminService::toDto).toList();
    }

    /** Stops an open request from taking offers (for example a duplicate or misuse). */
    @Transactional
    public AdminRfq close(Long id) {
        Rfq r = rfqs.findById(id).orElseThrow(() -> ApiException.notFound("الطلب"));
        if (r.getStatus() != RfqStatus.OPEN && r.getStatus() != RfqStatus.DRAFT) {
            throw ApiException.badRequest("الطلب مغلق أو تمت ترسيته");
        }
        r.setStatus(RfqStatus.CLOSED);
        return toDto(r);
    }

    private ClientCompany companyFor(CreateUserRequest req) {
        if (req.companyId() != null) {
            return companies.findById(req.companyId()).orElseThrow(() -> ApiException.notFound("الشركة"));
        }
        NewCompany n = req.newCompany();
        if (n == null) {
            throw ApiException.badRequest("اختاروا شركة العميل أو أضيفوا شركة جديدة");
        }
        ClientCompany c = new ClientCompany();
        c.setName(n.name().trim());
        c.setCrNumber(n.crNumber());
        c.setSector(n.sector());
        c.setCity(n.city());
        c.setFoundedOn(n.foundedOn());
        return companies.save(c);
    }

    private Insurer insurerFor(CreateUserRequest req) {
        if (req.insurerId() != null) {
            return insurers.findById(req.insurerId()).orElseThrow(() -> ApiException.notFound("شركة التأمين"));
        }
        NewInsurer n = req.newInsurer();
        if (n == null) {
            throw ApiException.badRequest("اختاروا شركة التأمين أو أضيفوا شركة جديدة");
        }
        Insurer i = new Insurer();
        i.setNameAr(n.nameAr().trim());
        i.setNameEn(n.nameEn().trim());
        i.setColor(n.color() == null || n.color().isBlank() ? "#475569" : n.color());
        return insurers.save(i);
    }

    private User find(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("المستخدم"));
    }

    private static String temporaryPassword() {
        StringBuilder s = new StringBuilder("Qr-");
        for (int i = 0; i < 9; i++) {
            s.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return s.toString();
    }

    static AdminUser toDto(User u) {
        return new AdminUser(u.getId(), u.getEmail(), u.getFullName(), u.getRole(),
                u.getCompany() == null ? null : u.getCompany().getId(),
                u.getCompany() == null ? null : u.getCompany().getName(),
                u.getInsurer() == null ? null : u.getInsurer().getId(),
                u.getInsurer() == null ? null : u.getInsurer().getNameAr(),
                u.isEnabled(), Boolean.TRUE.equals(u.getMustChangePassword()), u.getCreatedAt(), u.getLastLoginAt());
    }

    static AdminRfq toDto(Rfq r) {
        return new AdminRfq(r.getId(), r.getReference(), r.getTitle(), r.getCompany().getId(), r.getCompany().getName(),
                r.getStatus(), Mappers.members(r), r.getClasses().size(),
                (int) r.getQuotes().stream().filter(q -> q.getStatus() != QuoteStatus.WITHDRAWN).count(),
                Mappers.pricingNow(r), r.getPolicyStart(), r.getDeadline(), r.getCreatedAt(),
                r.getAwardedQuote() == null ? null : r.getAwardedQuote().getInsurer().getNameAr());
    }
}
