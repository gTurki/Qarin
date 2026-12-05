package com.example.qarin.config;

import com.example.qarin.domain.*;
import com.example.qarin.repo.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Seeds the unified hospital list, demo accounts and the Demo Day scenario on an empty database.
 * Insurers and companies are fictional; hospital names are public provider names, their network
 * membership here is demo data only.
 */
@Component
public class DataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    public static final String DEMO_PASSWORD = "Qarin@2026";

    private final boolean enabled;
    private final HospitalRepository hospitals;
    private final InsurerRepository insurers;
    private final ClientCompanyRepository companies;
    private final UserRepository users;
    private final RfqRepository rfqs;
    private final PasswordEncoder encoder;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public DataSeeder(@Value("${qarin.seed.enabled:true}") boolean enabled, HospitalRepository hospitals,
                      InsurerRepository insurers, ClientCompanyRepository companies, UserRepository users,
                      RfqRepository rfqs, PasswordEncoder encoder, org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.enabled = enabled;
        this.hospitals = hospitals;
        this.insurers = insurers;
        this.companies = companies;
        this.users = users;
        this.rfqs = rfqs;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        migrateRoles();
        if (!enabled) {
            return;
        }
        if (users.count() > 0) {
            seedMarketplace();
            backfillQuoteCensus();
            return;
        }
        log.info("Seeding Qarin demo data...");
        Map<String, Hospital> h = seedHospitals();

        Insurer nakheel = insurer("النخيل للتأمين", "Nakheel Insurance", "#d97706");
        Insurer dir = insurer("درع الصحة للتأمين", "Dir Health Insurance", "#0f766e");
        Insurer mathalla = insurer("مظلة للتأمين التعاوني", "Mathalla Cooperative", "#7c3aed");
        Insurer rawa = insurer("رواء للتأمين", "Rawa Insurance", "#2563eb");

        ClientCompany masar = company("شركة مسار للمقاولات", "1010000001", "المقاولات والإنشاءات", "الرياض");
        ClientCompany khaleej = company("مصنع الخليج للأغذية", "2050000002", "الصناعات الغذائية", "الدمام");

        user("client@qarin.sa", "سارة العتيبي - الموارد البشرية", Role.CLIENT, masar, null);
        user("food@qarin.sa", "عبدالله الدوسري - الموارد البشرية", Role.CLIENT, khaleej, null);
        user("nakheel@qarin.sa", "مكتتب - النخيل", Role.INSURER, null, nakheel);
        user("dir@qarin.sa", "مكتتب - درع الصحة", Role.INSURER, null, dir);
        user("mathalla@qarin.sa", "مكتتب - مظلة", Role.INSURER, null, mathalla);
        user("rawa@qarin.sa", "مكتتب - رواء", Role.INSURER, null, rawa);
        user("admin@qarin.sa", "إدارة منصة قارن", Role.ADMIN, null, null);

        // ---- Demo Day scenario: two classes, five hospitals, three quotes.
        List<Hospital> five = List.of(h.get("habib-olaya"), h.get("kingdom"), h.get("dallah"), h.get("mouwasat-ryd"), h.get("german-ryd"));
        Rfq demo = rfq(masar, "تجديد التأمين الطبي للموظفين 2027", RfqStatus.OPEN, 9);
        RfqClass a = rfqClass(demo, "الفئة A", 0, BenefitSpec.builder()
                .annualLimit(1_000_000).roomType(RoomType.PRIVATE).dentalLimit(5000).opticalLimit(1500)
                .maternityLimit(20000).opCopayPercent(10).opCopayCap(50).pharmacyCopayPercent(10)
                .chronicCovered(true).preexistingCovered(true).worldwideEmergency(true).build(), five, 18, 14, 30, 2);
        RfqClass b = rfqClass(demo, "الفئة B", 1, BenefitSpec.builder()
                .annualLimit(1_000_000).roomType(RoomType.SHARED).dentalLimit(2000).opticalLimit(800)
                .maternityLimit(15000).opCopayPercent(20).opCopayCap(100).pharmacyCopayPercent(20)
                .chronicCovered(true).preexistingCovered(true).worldwideEmergency(false).build(), five, 120, 40, 70, 4);

        // Cheapest by total, but drops Dr. Sulaiman Al Habib from both classes.
        Quote qn = quote(demo, nakheel, null, "سعر تنافسي لعميل جديد.");
        quoteClass(qn, a, "NK-Gold", a.getBenefits().toBuilder().build(), without(five, "habib-olaya", h), 8200, 12100, 6400, 26500);
        quoteClass(qn, b, "NK-Silver", b.getBenefits().toBuilder().build(), without(five, "habib-olaya", h), 3500, 5400, 2800, 12000);

        // Fully compliant, adds one hospital on top.
        Quote qd = quote(demo, dir, null, "مطابق للطلب بالكامل مع إضافة مستشفى الحمادي.");
        List<Hospital> plus = new ArrayList<>(five);
        plus.add(h.get("hammadi"));
        quoteClass(qd, a, "Net 1", a.getBenefits().toBuilder().build(), plus, 9800, 14500, 7600, 31000);
        quoteClass(qd, b, "Net 3", b.getBenefits().toBuilder().build(), five, 3900, 6100, 3100, 13500);

        // Looks cheaper per member, but does not insure seniors and cuts dental in class B.
        Quote qm = quote(demo, mathalla, "لا يشمل كبار السن فوق 65 سنة إلا بعد تعبئة نموذج الإفصاح الطبي.", null);
        quoteClass(qm, a, "NW5", a.getBenefits().toBuilder().build(), five, 9300, 13800, 7200, null);
        quoteClass(qm, b, "NW2", b.getBenefits().toBuilder().dentalLimit(1500).opCopayCap(150).build(), five, 3700, 5800, 2950, null);
        rfqs.save(demo);

        // ---- Second open request, one quote so far.
        Rfq food = rfq(khaleej, "التأمين الطبي لعمال المصنع", RfqStatus.OPEN, 14);
        List<Hospital> east = List.of(h.get("mouwasat-dmm"), h.get("almana"), h.get("dmc"));
        RfqClass fc = rfqClass(food, "الفئة C", 0, BenefitSpec.builder()
                .annualLimit(500_000).roomType(RoomType.SHARED).dentalLimit(1000).opticalLimit(500)
                .maternityLimit(10000).opCopayPercent(20).opCopayCap(75).pharmacyCopayPercent(20)
                .chronicCovered(true).preexistingCovered(true).worldwideEmergency(false).build(), east, 260, 30, 45, 0);
        Quote fq = quote(food, dir, null, null);
        quoteClass(fq, fc, "Net 4", fc.getBenefits().toBuilder().build(), east, 1450, 2900, 1250, null);
        rfqs.save(food);

        // ---- Historic awarded request, for market statistics.
        Rfq old = rfq(khaleej, "التأمين الطبي للإدارة 2026", RfqStatus.AWARDED, -200);
        List<Hospital> eastPremium = List.of(h.get("habib-khobar"), h.get("almana"), h.get("moosa"));
        RfqClass oc = rfqClass(old, "الفئة A", 0, BenefitSpec.builder()
                .annualLimit(1_000_000).roomType(RoomType.PRIVATE).dentalLimit(4000).opticalLimit(1200)
                .maternityLimit(20000).opCopayPercent(10).opCopayCap(50).pharmacyCopayPercent(10)
                .chronicCovered(true).preexistingCovered(true).worldwideEmergency(true).build(), eastPremium, 25, 18, 40, 1);
        Quote o1 = quote(old, nakheel, null, null);
        quoteClass(o1, oc, "NK-Gold", oc.getBenefits().toBuilder().build(), eastPremium, 8900, 13200, 6900, 28000);
        Quote o2 = quote(old, rawa, null, null);
        quoteClass(o2, oc, "R-Platinum", oc.getBenefits().toBuilder().build(), eastPremium, 9400, 13900, 7100, 29500);
        o1.setStatus(QuoteStatus.ACCEPTED);
        o2.setStatus(QuoteStatus.REJECTED);
        rfqs.save(old);
        old.setAwardedQuote(o1);

        seedMarketplace();
        backfillQuoteCensus();
        log.info("Seed complete. Demo password for every account: {}", DEMO_PASSWORD);
    }

    private Map<String, Hospital> seedHospitals() {
        Object[][] rows = {
                {"habib-olaya", "Dr. Sulaiman Al Habib Hospital - Olaya", "مستشفى د. سليمان الحبيب - العليا", "الرياض", "HOSPITAL", 1},
                {"kingdom", "Kingdom Hospital", "مستشفى المملكة", "الرياض", "HOSPITAL", 1},
                {"fakeeh-ryd", "Dr. Soliman Fakeeh Hospital - Riyadh", "مستشفى د. سليمان فقيه - الرياض", "الرياض", "HOSPITAL", 1},
                {"dallah", "Dallah Hospital - Al Nakheel", "مستشفى دله - النخيل", "الرياض", "HOSPITAL", 2},
                {"mouwasat-ryd", "Al Mouwasat Hospital - Riyadh", "مستشفى المواساة - الرياض", "الرياض", "HOSPITAL", 2},
                {"german-ryd", "Saudi German Hospital - Riyadh", "المستشفى السعودي الألماني - الرياض", "الرياض", "HOSPITAL", 2},
                {"hammadi", "Al Hammadi Hospital - Olaya", "مستشفى الحمادي - العليا", "الرياض", "HOSPITAL", 2},
                {"smc", "Specialized Medical Center Hospital", "مستشفى المركز التخصصي الطبي", "الرياض", "HOSPITAL", 2},
                {"magrabi-ryd", "Magrabi Eye Hospital - Riyadh", "مستشفى مغربي للعيون - الرياض", "الرياض", "HOSPITAL", 2},
                {"hayat-ryd", "Hayat National Hospital - Riyadh", "مستشفى الحياة الوطني - الرياض", "الرياض", "HOSPITAL", 3},
                {"riyadh-care", "Riyadh Care Hospital", "مستشفى رعاية الرياض", "الرياض", "HOSPITAL", 3},
                {"ram-dental", "Ram Dental Clinics", "عيادات رام للأسنان", "الرياض", "DENTAL", 3},
                {"iman", "Al Iman General Hospital (MOH)", "مستشفى الإيمان العام", "الرياض", "HOSPITAL", 4},
                {"fakeeh-jed", "Dr. Soliman Fakeeh Hospital - Jeddah", "مستشفى د. سليمان فقيه - جدة", "جدة", "HOSPITAL", 1},
                {"imc", "International Medical Center", "المركز الطبي الدولي", "جدة", "HOSPITAL", 1},
                {"german-jed", "Saudi German Hospital - Jeddah", "المستشفى السعودي الألماني - جدة", "جدة", "HOSPITAL", 2},
                {"erfan", "Dr. Erfan & Bagedo General Hospital", "مستشفى د. عرفان وباقدو العام", "جدة", "HOSPITAL", 2},
                {"national-jed", "National Hospital - Jeddah", "المستشفى الوطني - جدة", "جدة", "HOSPITAL", 3},
                {"kfgh-jed", "King Fahd General Hospital (MOH)", "مستشفى الملك فهد العام - جدة", "جدة", "HOSPITAL", 4},
                {"habib-khobar", "Dr. Sulaiman Al Habib Hospital - Khobar", "مستشفى د. سليمان الحبيب - الخبر", "الخبر", "HOSPITAL", 1},
                {"almana", "Almana General Hospital - Khobar", "مستشفى المانع العام - الخبر", "الخبر", "HOSPITAL", 2},
                {"mouwasat-dmm", "Al Mouwasat Hospital - Dammam", "مستشفى المواساة - الدمام", "الدمام", "HOSPITAL", 2},
                {"dmc", "Dammam Medical Complex (MOH)", "مجمع الدمام الطبي", "الدمام", "HOSPITAL", 4},
                {"moosa", "Al Moosa Specialist Hospital", "مستشفى الموسى التخصصي", "الأحساء", "HOSPITAL", 2},
                {"mouwasat-med", "Al Mouwasat Hospital - Madinah", "مستشفى المواساة - المدينة المنورة", "المدينة المنورة", "HOSPITAL", 2},
                {"german-med", "Saudi German Hospital - Madinah", "المستشفى السعودي الألماني - المدينة المنورة", "المدينة المنورة", "HOSPITAL", 2},
                {"kfh-med", "King Fahad Hospital - Madinah (MOH)", "مستشفى الملك فهد - المدينة المنورة", "المدينة المنورة", "HOSPITAL", 4},
                {"noor", "Al Noor Specialist Hospital (MOH)", "مستشفى النور التخصصي", "مكة المكرمة", "HOSPITAL", 4},
                {"abha-private", "Abha Private Hospital", "مستشفى أبها الخاص", "أبها", "HOSPITAL", 3},
                {"hayat-abha", "Hayat National Hospital - Abha", "مستشفى الحياة الوطني - أبها", "أبها", "HOSPITAL", 3},
                {"asir", "Asir Central Hospital (MOH)", "مستشفى عسير المركزي", "أبها", "HOSPITAL", 4},
                {"qassim-national", "Qassim National Hospital", "مستشفى القصيم الوطني", "بريدة", "HOSPITAL", 3},
        };
        Map<String, Hospital> map = new LinkedHashMap<>();
        for (Object[] r : rows) {
            Hospital x = new Hospital();
            x.setNameEn((String) r[1]);
            x.setNameAr((String) r[2]);
            x.setCity((String) r[3]);
            x.setType((String) r[4]);
            x.setTier((Integer) r[5]);
            map.put((String) r[0], hospitals.save(x));
        }
        return map;
    }

    private static List<Hospital> without(List<Hospital> list, String key, Map<String, Hospital> h) {
        return list.stream().filter(x -> x != h.get(key)).toList();
    }

    private Insurer insurer(String ar, String en, String color) {
        Insurer i = new Insurer();
        i.setNameAr(ar);
        i.setNameEn(en);
        i.setColor(color);
        return insurers.save(i);
    }

    private ClientCompany company(String name, String cr, String sector, String city) {
        ClientCompany c = new ClientCompany();
        c.setName(name);
        c.setCrNumber(cr);
        c.setSector(sector);
        c.setCity(city);
        return companies.save(c);
    }

    private void user(String email, String name, Role role, ClientCompany company, Insurer insurer) {
        User u = new User();
        u.setEmail(email);
        u.setFullName(name);
        u.setRole(role);
        u.setCompany(company);
        u.setInsurer(insurer);
        u.setPasswordHash(encoder.encode(DEMO_PASSWORD));
        users.save(u);
    }

    private static int seq = 41000;

    private Rfq rfq(ClientCompany company, String title, RfqStatus status, int deadlineInDays) {
        Rfq r = new Rfq();
        r.setReference("QRN-2026-" + (seq += 137));
        r.setTitle(title);
        r.setCompany(company);
        r.setStatus(status);
        Instant published = Instant.now().minus(Math.max(1, -deadlineInDays + 14), ChronoUnit.DAYS);
        r.setCreatedAt(published.minus(1, ChronoUnit.DAYS));
        r.setPublishedAt(published);
        r.setDeadline(LocalDate.now().plusDays(deadlineInDays));
        r.setPolicyStart(LocalDate.now().plusDays(deadlineInDays + 20));
        return r;
    }

    private static RfqClass rfqClass(Rfq r, String name, int pos, BenefitSpec b, List<Hospital> hs,
                                     int emp, int sp, int ch, int sr) {
        RfqClass c = new RfqClass();
        c.setRfq(r);
        c.setName(name);
        c.setPosition(pos);
        c.setBenefits(b);
        c.setHospitals(new LinkedHashSet<>(hs));
        c.setEmployees(emp);
        c.setSpouses(sp);
        c.setChildren(ch);
        c.setSeniors(sr);
        r.getClasses().add(c);
        return c;
    }

    private static Quote quote(Rfq r, Insurer insurer, String exclusions, String notes) {
        Quote q = new Quote();
        q.setRfq(r);
        q.setInsurer(insurer);
        q.setExclusions(exclusions);
        q.setNotes(notes);
        q.setSubmittedAt(r.getPublishedAt().plus(2, ChronoUnit.DAYS));
        r.getQuotes().add(q);
        return q;
    }

    private static void quoteClass(Quote q, RfqClass rc, String network, BenefitSpec b, List<Hospital> hs,
                                   Integer emp, Integer sp, Integer ch, Integer sr) {
        QuoteClass qc = new QuoteClass();
        qc.setQuote(q);
        qc.setRfqClass(rc);
        qc.setNetworkName(network);
        qc.setBenefits(b);
        qc.setHospitals(new LinkedHashSet<>(hs));
        qc.setRateEmployee(bd(emp));
        qc.setRateSpouse(bd(sp));
        qc.setRateChild(bd(ch));
        qc.setRateSenior(bd(sr));
        q.getClasses().add(qc);
    }

    private static BigDecimal bd(Integer v) {
        return v == null ? null : BigDecimal.valueOf(v);
    }

    /** Quotes stored before revisions existed: record the member count they were priced on. */
    /**
     * Roles changed (broker removed, regulator became the platform admin). The column was created as a
     * MySQL enum of the old values, so widen it to text and move existing rows to the new role.
     */
    private void migrateRoles() {
        jdbc.execute("ALTER TABLE users MODIFY role VARCHAR(20) NOT NULL");
        jdbc.update("DELETE FROM users WHERE role = 'BROKER' AND id NOT IN (SELECT created_by_id FROM (SELECT created_by_id FROM rfq WHERE created_by_id IS NOT NULL) x)");
        jdbc.update("UPDATE users SET role = 'ADMIN', email = 'admin@qarin.sa', full_name = 'إدارة منصة قارن' WHERE role = 'REGULATOR'");
    }

    /**
     * Four more open requests with no offers yet, so the insurer marketplace has a realistic list
     * (as in the team design). Added once, also to databases seeded before.
     */
    private void seedMarketplace() {
        if (companies.findAll().stream().anyMatch(c -> "4030000003".equals(c.getCrNumber()))) {
            return;
        }
        List<Hospital> all = hospitals.findAll();
        java.util.function.Function<String, List<Hospital>> top = city -> all.stream()
                .filter(x -> city.equals(x.getCity()) && x.getTier() != null && x.getTier() <= 2).limit(3).toList();
        BenefitSpec gold = BenefitSpec.builder().annualLimit(1_000_000).roomType(RoomType.PRIVATE).dentalLimit(5000).opticalLimit(1500)
                .maternityLimit(20000).opCopayPercent(0).opCopayCap(0).build();
        BenefitSpec silver = BenefitSpec.builder().annualLimit(1_000_000).roomType(RoomType.SHARED).dentalLimit(3000).opticalLimit(800)
                .maternityLimit(15000).opCopayPercent(10).opCopayCap(50).build();
        BenefitSpec basic = BenefitSpec.builder().annualLimit(500_000).roomType(RoomType.SHARED).dentalLimit(2000).opticalLimit(400)
                .maternityLimit(15000).opCopayPercent(20).opCopayCap(100).build();

        ClientCompany retail = company("أسواق البحر الأحمر", "4030000003", "التجزئة", "جدة");
        Rfq r1 = rfq(retail, "تجديد التأمين الطبي 2027", RfqStatus.OPEN, 9);
        r1.setReference("QRN-2026-42011");
        r1.setNotes("نفضّل شبكة طبية واسعة داخل جدة، ونرغب بتغطية الأسنان في الفئات العليا. للاستفسار: 0551234567 أو hr@redsea-markets.sa");
        rfqClass(r1, "الإدارة العليا (VIP)", 0, gold, top.apply("جدة"), 12, 10, 24, 2);
        rfqClass(r1, "الفئة A", 1, gold, top.apply("جدة"), 40, 30, 70, 4);
        rfqClass(r1, "الفئة B", 2, silver, List.of(), 85, 50, 110, 3);
        rfqClass(r1, "الفئة C", 3, basic, List.of(), 175, 40, 60, 0);
        rfqs.save(r1);

        ClientCompany factory = company("مصنع الشرقية للبلاستيك", "2050000004", "الصناعة", "الدمام");
        Rfq r2 = rfq(factory, "تجديد التأمين الطبي 2027", RfqStatus.OPEN, 3);
        r2.setReference("QRN-2026-42024");
        rfqClass(r2, "الفئة A", 0, silver, top.apply("الدمام"), 14, 10, 22, 1);
        rfqClass(r2, "الفئة C", 1, basic, List.of(), 80, 12, 20, 0);
        rfqs.save(r2);

        ClientCompany tech = company("حلول السحابة للتقنية", "1010000005", "التقنية", "الرياض");
        Rfq r3 = rfq(tech, "التأمين الطبي للموظفين 2027", RfqStatus.OPEN, 12);
        r3.setReference("QRN-2026-42037");
        rfqClass(r3, "الفئة A", 0, gold, top.apply("الرياض"), 8, 6, 12, 0);
        rfqClass(r3, "الفئة B", 1, silver, top.apply("الرياض"), 50, 22, 30, 2);
        rfqs.save(r3);

        ClientCompany transport = company("ساحل الشرق للنقل والخدمات اللوجستية", "2051000006", "النقل", "الخبر");
        Rfq r4 = rfq(transport, "تجديد التأمين الطبي 2027", RfqStatus.OPEN, 8);
        r4.setReference("QRN-2026-42049");
        rfqClass(r4, "الفئة A", 0, gold, top.apply("الخبر"), 9, 7, 15, 1);
        rfqClass(r4, "الفئة B", 1, silver, List.of(), 27, 15, 30, 0);
        rfqClass(r4, "الفئة C", 2, basic, List.of(), 85, 10, 14, 0);
        rfqs.save(r4);
        log.info("Added four open demo requests for the insurer marketplace.");
    }

    private void backfillQuoteCensus() {
        // Data saved before the regulatory minimums (fixed 1,000,000 annual limit, maternity, dental and optical
        // floors) is brought up to them once. Later offers are left as sent, so the comparison can flag them.
        boolean legacy = rfqs.findAll().stream().flatMap(r -> r.getClasses().stream()).anyMatch(c -> c.getBenefits() != null
                && (com.example.qarin.domain.BenefitRules.violation(c.getBenefits()) != null
                || !Integer.valueOf(com.example.qarin.domain.BenefitRules.ANNUAL_LIMIT).equals(c.getBenefits().getAnnualLimit())));
        if (legacy) {
            for (Rfq r : rfqs.findAll()) {
                r.getClasses().forEach(c -> c.setBenefits(com.example.qarin.domain.BenefitRules.normalize(c.getBenefits())));
                r.getQuotes().forEach(q -> q.getClasses().forEach(qc -> qc.setBenefits(com.example.qarin.domain.BenefitRules.normalize(qc.getBenefits()))));
            }
            log.info("Brought saved requests and offers up to the regulatory benefit minimums.");
        }
        // Class names show the class letter only ("الفئة A"), not a department such as "الإدارة (A)".
        java.util.regex.Pattern dept = java.util.regex.Pattern.compile("^.+\\s\\(([A-Z])\\)$");
        rfqs.findAll().forEach(r -> r.getClasses().forEach(c -> {
            java.util.regex.Matcher m = c.getName() == null ? null : dept.matcher(c.getName().trim());
            if (m != null && m.matches()) c.setName("الفئة " + m.group(1));
        }));
        for (Rfq r : rfqs.findAll()) {
            int members = com.example.qarin.service.Mappers.members(r);
            r.getQuotes().stream().filter(q -> q.getMembersAtSubmit() == 0).forEach(q -> q.setMembersAtSubmit(members));
            // Demo: the tech company was founded this year and buys its first group policy (a "new" request, no claims history).
            if ("QRN-2026-42037".equals(r.getReference())) {
                r.getCompany().setFoundedOn(java.time.LocalDate.of(2026, 3, 1));
                r.setClaimsFileName(null);
                r.setClaimsFrom(null);
                r.setClaimsTo(null);
                continue;
            }
            // Demo claims history (30 months) for requests created before claims were required.
            if (r.getClaimsFileName() == null) {
                r.setClaimsFileName("claims_experience_2024-2026.pdf");
                r.setClaimsFrom(com.example.qarin.web.ClaimsController.DEMO_FROM);
                r.setClaimsTo(com.example.qarin.web.ClaimsController.DEMO_TO);
            }
            // Demo: the claims report covers full 2024 and 2025 plus the first half of 2026.
            if (java.time.LocalDate.of(2024, 6, 1).equals(r.getClaimsFrom()) && java.time.LocalDate.of(2026, 11, 30).equals(r.getClaimsTo())) {
                r.setClaimsFrom(com.example.qarin.web.ClaimsController.DEMO_FROM);
                r.setClaimsTo(com.example.qarin.web.ClaimsController.DEMO_TO);
            }
        }
        // Demo: رواء has started pricing the open request but has not sent an offer yet.
        insurers.findAll().stream().filter(i -> "Rawa Insurance".equals(i.getNameEn())).findFirst().ifPresent(rawa ->
                rfqs.findAll().stream().filter(r -> r.getStatus() == RfqStatus.OPEN && !r.getQuotes().isEmpty())
                        .filter(r -> r.getPricingIntents().stream().noneMatch(p -> p.getInsurer().getId().equals(rawa.getId())))
                        .forEach(r -> {
                            PricingIntent p = new PricingIntent();
                            p.setRfq(r);
                            p.setInsurer(rawa);
                            p.setStartedAt(java.time.Instant.now());
                            r.getPricingIntents().add(p);
                        }));
        // Founding dates: Masar is an established company (30-month claims rule), Khaleej is young (exempt).
        for (ClientCompany c : companies.findAll()) {
            if (c.getFoundedOn() != null) continue;
            c.setFoundedOn(c.getName().contains("الخليج") ? java.time.LocalDate.of(2025, 2, 1) : java.time.LocalDate.of(2015, 3, 15));
        }
    }
}
