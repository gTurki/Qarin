package com.example.qarin.service;

import com.example.qarin.dto.RealOfferDtos.Cell;
import com.example.qarin.dto.RealOfferDtos.CellStatus;
import com.example.qarin.dto.RealOfferDtos.CensusCheck;
import com.example.qarin.dto.RealOfferDtos.ClassMatrix;
import com.example.qarin.dto.RealOfferDtos.Extra;
import com.example.qarin.dto.RealOfferDtos.Flag;
import com.example.qarin.dto.RealOfferDtos.Offer;
import com.example.qarin.dto.RealOfferDtos.OfferClass;
import com.example.qarin.dto.RealOfferDtos.Overview;
import com.example.qarin.dto.RealOfferDtos.Request;
import com.example.qarin.dto.RealOfferDtos.Row;
import com.example.qarin.dto.RealOfferDtos.Severity;
import com.example.qarin.dto.RealOfferDtos.Source;
import com.example.qarin.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Reads the AI team's extraction results (ai/output/*.offer.json) and the company requests
 * (ai/schema/company_request.example.json, ai/client2/*.json) and compares every offer with
 * the request it answers. Works offline: no model call happens here.
 */
@Service
public class RealOffersService {

    private static final List<String> CATEGORIES = List.of("employee", "spouse", "child", "senior");
    private static final Map<String, String> CATEGORY_AR = Map.of(
            "employee", "الموظف", "spouse", "الزوج/ة", "child", "الأبناء", "senior", "كبار السن");
    private static final List<String> ROOMS = List.of("shared", "semi_private", "private", "suite");
    private static final Map<String, String> ROOM_AR = Map.of(
            "shared", "مشتركة", "semi_private", "شبه خاصة", "private", "خاصة", "suite", "جناح");

    private final JsonMapper json = JsonMapper.builder().build();
    private final Path aiDir;

    public RealOffersService(@Value("${qarin.ai.dir:ai}") String aiDir) {
        this.aiDir = Path.of(aiDir);
    }

    public Overview overview() {
        List<JsonNode> requests = new ArrayList<>();
        readIfExists(aiDir.resolve("schema/company_request.example.json")).ifPresent(requests::add);
        listJson(aiDir.resolve("client2")).forEach(p -> readIfExists(p).ifPresent(requests::add));
        if (requests.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "ملفات طلبات الشركات غير موجودة في مجلد ai");
        }

        Map<JsonNode, List<JsonNode[]>> grouped = new LinkedHashMap<>();
        requests.forEach(r -> grouped.put(r, new ArrayList<>()));
        for (Path p : listJson(aiDir.resolve("output"))) {
            readIfExists(p).ifPresent(offer -> {
                JsonNode req = matchRequest(offer, requests);
                grouped.get(req).add(new JsonNode[]{offer, json.valueToTree(fileName(p))});
            });
        }

        List<Request> out = new ArrayList<>();
        grouped.forEach((req, offers) -> {
            if (!offers.isEmpty()) {
                out.add(build(req, offers));
            }
        });
        return new Overview("مستخرجة من ملفات PDF حقيقية بنموذج الذكاء الاصطناعي (ai/output)", out);
    }

    // ------------------------------------------------------------------ building

    private Request build(JsonNode req, List<JsonNode[]> offerNodes) {
        JsonNode byClass = req.path("census").path("by_class");
        List<String> classKeys = new ArrayList<>(byClass.propertyNames());
        int members = intOr(req.path("census").path("total_members"), 0);

        List<Draft> drafts = new ArrayList<>();
        for (JsonNode[] pair : offerNodes) {
            drafts.add(new Draft(pair[0], stripExt(pair[1].asString())));
        }
        drafts.sort(Comparator.comparing(d -> str(d.node.path("insurer").path("name"))));

        Map<String, List<Row>> rowsByClass = new LinkedHashMap<>();
        for (String ck : classKeys) {
            JsonNode census = byClass.path(ck);
            JsonNode need = req.path("requirements").path(ck);
            List<Row> rows = new ArrayList<>();
            rows.add(row("الأعضاء المسعّرون", drafts, d -> pricing(d, ck, census)));
            rows.add(row("نوع الغرفة", drafts, d -> room(d, ck, need)));
            rows.add(row("حد الأسنان", drafts, d -> minLimit(d, ck, "dental", "basic_limit", need.path("dental").path("basic_limit_min"), "حد الأسنان")));
            rows.add(row("حد النظارات", drafts, d -> minLimit(d, ck, "optical", "limit", need.path("optical").path("limit_min"), "حد النظارات")));
            rows.add(row("الولادة", drafts, d -> maternity(d, ck, need.path("maternity"))));
            rows.add(row("نسبة التحمل في العيادات", drafts, d -> deductible(d, ck, need.path("deductible").path("outpatient_pct_max"))));
            rowsByClass.put(ck, rows);
        }

        for (Draft d : drafts) {
            census(d, members);
        }

        List<Offer> offers = drafts.stream().map(d -> d.toOffer(classKeys, members)).toList();
        Offer cheapest = offers.stream().filter(o -> o.perMember() != null)
                .min(Comparator.comparing(Offer::perMember)).orElse(null);
        Offer recommended = offers.stream().filter(o -> o.redCount() == 0 && o.perMember() != null)
                .min(Comparator.comparing((Offer o) -> -o.compliance()).thenComparing(Offer::perMember)).orElse(null);
        Offer closest = recommended != null ? recommended : offers.stream().filter(o -> o.perMember() != null)
                .min(Comparator.comparing(Offer::redCount).thenComparing(o -> -o.compliance()).thenComparing(Offer::perMember))
                .orElse(null);

        List<Offer> ranked = offers.stream().map(o -> withRanks(o, o == cheapest, o == recommended))
                .sorted(Comparator.comparing((Offer o) -> o.perMember() == null ? Double.MAX_VALUE : o.perMember()))
                .toList();

        List<ClassMatrix> matrices = new ArrayList<>();
        for (String ck : classKeys) {
            JsonNode c = byClass.path(ck);
            Map<String, Integer> census = new LinkedHashMap<>();
            int n = 0;
            for (String cat : CATEGORIES) {
                int v = intOr(c.path(cat), 0);
                census.put(cat, v);
                n += v;
            }
            matrices.add(new ClassMatrix(ck, "الفئة " + ck.substring(1), n, census, rowsByClass.get(ck)));
        }

        return new Request(
                str(req.path("request_id")),
                str(req.path("company").path("name")),
                str(req.path("company").path("sector")),
                members,
                CATEGORIES,
                ranked,
                matrices,
                headline(cheapest, recommended, closest));
    }

    private static Offer withRanks(Offer o, boolean cheapest, boolean recommended) {
        return new Offer(o.id(), o.file(), o.insurer(), o.insurerShort(), o.quoteRef(), o.quoteDate(), o.status(), o.totalExclVat(),
                o.totalInclVat(), o.perMember(), o.census(), o.classes(), o.flags(), o.redCount(), o.orangeCount(),
                o.compliance(), cheapest, recommended, o.warnings(), o.extras());
    }

    private static String headline(Offer cheapest, Offer recommended, Offer closest) {
        StringBuilder sb = new StringBuilder();
        if (cheapest != null) {
            List<Flag> red = cheapest.flags().stream().filter(f -> f.severity() == Severity.RED).toList();
            if (red.isEmpty()) {
                sb.append("العرض الأرخص للعضو (").append(cheapest.insurerShort()).append(") بدون نواقص جوهرية. ");
            } else {
                sb.append("العرض الأرخص للعضو (").append(cheapest.insurerShort()).append(") يتضمن ").append(red.size())
                        .append(" نقص جوهري، أبرزها: ").append(label(red.getFirst())).append(". ");
            }
        }
        if (recommended != null) {
            sb.append("العرض الموصى به: ").append(recommended.insurerShort()).append(" بتكلفة ")
                    .append(ComparisonService.money((int) round(recommended.perMember()))).append(" ريال للعضو.");
        } else if (closest != null) {
            sb.append("لا يوجد عرض خالٍ من النواقص الجوهرية. الأقرب إلى الطلب: ").append(closest.insurerShort()).append(" (")
                    .append(closest.redCount()).append(" نقص جوهري، مطابقة ").append(closest.compliance()).append("%).");
        }
        return sb.toString().trim();
    }

    private static String label(Flag f) {
        return f.className() == null ? f.messageAr() : f.className() + ": " + f.messageAr();
    }

    private interface CellFn {
        Cell apply(Draft d);
    }

    private static Row row(String label, List<Draft> drafts, CellFn fn) {
        Map<String, Cell> byOffer = new LinkedHashMap<>();
        for (Draft d : drafts) {
            byOffer.put(d.id, fn.apply(d));
        }
        return new Row(label, byOffer);
    }

    // ------------------------------------------------------------------ checks

    private Cell pricing(Draft d, String ck, JsonNode census) {
        JsonNode rates = d.node.path("rates_per_person").path(ck);
        Source src = source(d.node.path("rates_per_person"));
        if (rates.isMissingNode()) {
            d.flag(Severity.RED, ck, "الفئة غير موجودة في العرض");
            return new Cell("كل الأعضاء", "الفئة غير مسعّرة", CellStatus.MISSING, src);
        }
        List<String> missing = new ArrayList<>();
        int missingMembers = 0;
        for (String cat : CATEGORIES) {
            int n = intOr(census.path(cat), 0);
            if (n == 0) {
                continue;
            }
            Double r = num(rates.path(cat));
            if (r == null && cat.equals("senior")) {
                r = num(rates.path("other"));
            }
            if (r == null) {
                missing.add(CATEGORY_AR.get(cat) + " (" + n + ")");
                missingMembers += n;
            }
        }
        if (missing.isEmpty()) {
            return d.cell("كل الأعضاء", "كل الفئات مسعّرة", CellStatus.MATCH, src);
        }
        d.flag(Severity.RED, ck, "غير مسعّر: " + String.join("، ", missing)
                + " - العرض يبدو أرخص لأنه يؤمّن " + missingMembers + " عضو أقل");
        return d.cell("كل الأعضاء", "غير مسعّر: " + String.join("، ", missing), CellStatus.MISSING, src);
    }

    private Cell room(Draft d, String ck, JsonNode need) {
        JsonNode node = d.node.path("core_benefits").path("room").path(ck);
        String offered = str(node.path("type"));
        String required = str(need.path("room"));
        Source src = source(node);
        String offeredAr = offered == null ? "غير مذكور" : ROOM_AR.getOrDefault(offered, offered);
        if (required == null) {
            return d.cell("—", offeredAr, CellStatus.NA, src);
        }
        String requiredAr = ROOM_AR.getOrDefault(required, required);
        if (offered == null) {
            d.flag(Severity.ORANGE, ck, "نوع الغرفة غير مذكور في العرض، يحتاج تأكيد");
            return d.cell(requiredAr, offeredAr, CellStatus.UNKNOWN, src);
        }
        int diff = ROOMS.indexOf(offered) - ROOMS.indexOf(required);
        if (diff < 0) {
            d.flag(Severity.RED, ck, "الغرفة أقل من المطلوب: المطلوب " + requiredAr + " والمعروض " + offeredAr);
            return d.cell(requiredAr, offeredAr, CellStatus.WORSE, src);
        }
        return d.cell(requiredAr, offeredAr, diff > 0 ? CellStatus.BETTER : CellStatus.MATCH, src);
    }

    private Cell minLimit(Draft d, String ck, String benefit, String field, JsonNode minNode, String labelAr) {
        JsonNode node = d.node.path("core_benefits").path(benefit).path(ck);
        Double offered = num(node.path(field));
        Double min = num(minNode);
        Source src = source(node);
        String offeredText = offered == null ? textOr(node.path(field), "غير مذكور") : riyal(offered);
        if (min == null) {
            return d.cell("—", offeredText, CellStatus.NA, src);
        }
        if (offered == null) {
            d.flag(Severity.ORANGE, ck, labelAr + " غير مذكور في العرض، يحتاج تأكيد");
            return d.cell(riyal(min), offeredText, CellStatus.UNKNOWN, src);
        }
        if (offered < min) {
            d.flag(Severity.RED, ck, labelAr + ": المطلوب " + riyal(min) + " والمعروض " + riyal(offered));
            return d.cell(riyal(min), offeredText, CellStatus.WORSE, src);
        }
        return d.cell(riyal(min), offeredText, offered > min ? CellStatus.BETTER : CellStatus.MATCH, src);
    }

    private Cell maternity(Draft d, String ck, JsonNode need) {
        JsonNode node = d.node.path("core_benefits").path("maternity").path(ck);
        String status = str(node.path("status"));
        Double limit = num(node.path("limit"));
        boolean required = need.path("required").asBoolean(false);
        Double min = num(need.path("limit_min"));
        Source src = source(node);
        String offeredText = status == null && limit == null ? "غير مذكور"
                : "not_covered".equals(status) ? "غير مغطاة"
                : limit != null ? riyal(limit) : "مغطاة";
        if (!required) {
            return d.cell("—", offeredText, CellStatus.NA, src);
        }
        String requiredText = min == null ? "مطلوبة" : riyal(min);
        if ("not_covered".equals(status)) {
            d.flag(Severity.RED, ck, "الولادة غير مغطاة");
            return d.cell(requiredText, offeredText, CellStatus.MISSING, src);
        }
        if (status == null && limit == null) {
            d.flag(Severity.ORANGE, ck, "تغطية الولادة غير مذكورة، تحتاج تأكيد");
            return d.cell(requiredText, offeredText, CellStatus.UNKNOWN, src);
        }
        if (min != null && limit != null && limit < min) {
            d.flag(Severity.RED, ck, "حد الولادة: المطلوب " + riyal(min) + " والمعروض " + riyal(limit));
            return d.cell(requiredText, offeredText, CellStatus.WORSE, src);
        }
        boolean better = min != null && limit != null && limit > min;
        return d.cell(requiredText, offeredText, better ? CellStatus.BETTER : CellStatus.MATCH, src);
    }

    private Cell deductible(Draft d, String ck, JsonNode maxNode) {
        JsonNode node = d.node.path("core_benefits").path("deductible").path(ck);
        Double pct = num(node.path("outpatient").path("pct"));
        Double cap = num(node.path("outpatient").path("cap_inside_ln"));
        Double max = num(maxNode);
        Source src = source(node);
        String offeredText = pct == null ? "غير مذكور"
                : fmtPct(pct) + (cap != null && pct > 0 ? " بحد " + riyal(cap) : "");
        if (max == null) {
            return d.cell("—", offeredText, CellStatus.NA, src);
        }
        String requiredText = "حتى " + fmtPct(max);
        if (pct == null) {
            d.flag(Severity.ORANGE, ck, "نسبة التحمل غير مذكورة، تحتاج تأكيد");
            return d.cell(requiredText, offeredText, CellStatus.UNKNOWN, src);
        }
        if (pct > max) {
            d.flag(Severity.ORANGE, ck, "نسبة تحمل أعلى: المطلوب حتى " + fmtPct(max) + " والمعروض " + fmtPct(pct));
            return d.cell(requiredText, offeredText, CellStatus.WORSE, src);
        }
        return d.cell(requiredText, offeredText, pct < max ? CellStatus.BETTER : CellStatus.MATCH, src);
    }

    private void census(Draft d, int requestMembers) {
        JsonNode check = d.node.path("census_check");
        Integer offerMembers = intOrNull(d.node.path("census_in_offer").path("total_members"));
        boolean stale;
        String msg;
        if (!check.isMissingNode() && !check.isNull() && check.has("stale")) {
            stale = check.path("stale").asBoolean(false);
            offerMembers = intOrNull(check.path("offer_members")) != null ? intOrNull(check.path("offer_members")) : offerMembers;
        } else {
            stale = offerMembers != null && offerMembers != requestMembers;
        }
        if (!stale && offerMembers != null && offerMembers != requestMembers) {
            stale = true;
        }
        if (stale) {
            msg = "العرض مبني على " + (offerMembers == null ? "عدد غير مذكور" : offerMembers + " عضو")
                    + " وآخر بيانات الشركة " + requestMembers + " عضو";
            d.flag(Severity.RED, null, msg);
        } else {
            msg = "مبني على آخر بيانات الشركة";
        }
        d.census = new CensusCheck(stale, offerMembers, requestMembers, msg);
    }

    // ------------------------------------------------------------------ drafts

    private final class Draft {
        final JsonNode node;
        final String id;
        final List<Flag> flags = new ArrayList<>();
        int known;
        int matched;
        CensusCheck census;

        Draft(JsonNode node, String id) {
            this.node = node;
            this.id = id;
        }

        void flag(Severity s, String classKey, String msg) {
            flags.add(new Flag(s, classKey == null ? null : "الفئة " + classKey.substring(1), msg));
        }

        Cell cell(String required, String offered, CellStatus status, Source src) {
            if (status != CellStatus.NA) {
                known++;
                if (status == CellStatus.MATCH || status == CellStatus.BETTER) {
                    matched++;
                }
            }
            return new Cell(required, offered, status, src);
        }

        Offer toOffer(List<String> classKeys, int requestMembers) {
            JsonNode insurer = node.path("insurer");
            JsonNode terms = node.path("terms");
            Double excl = num(terms.path("total_premium_excl_vat").path("value"));
            Double incl = num(terms.path("total_premium_incl_vat").path("value"));
            if (incl == null && excl != null) {
                incl = excl * 1.15;
            }
            int base = census != null && census.offerMembers() != null ? census.offerMembers() : requestMembers;
            Double perMember = excl == null || base == 0 ? null : excl / base;

            Map<String, JsonNode> offerClasses = new LinkedHashMap<>();
            JsonNode classes = node.path("classes");
            for (int i = 0; i < classes.size(); i++) {
                JsonNode c = classes.get(i);
                String mapped = str(c.path("mapped_client_class"));
                offerClasses.put(mapped != null ? mapped : str(c.path("class_id")), c);
            }
            List<OfferClass> outClasses = new ArrayList<>();
            for (String ck : classKeys) {
                JsonNode c = offerClasses.get(ck);
                JsonNode rates = node.path("rates_per_person").path(ck);
                Map<String, Double> r = new LinkedHashMap<>();
                for (String cat : List.of("employee", "spouse", "child", "child_over_18", "senior", "other")) {
                    r.put(cat, num(rates.path(cat)));
                }
                outClasses.add(new OfferClass(ck,
                        c == null ? null : str(c.path("raw_name")),
                        c == null ? null : str(c.path("network_raw")),
                        r,
                        num(node.path("rates_per_person").path("class_totals").path(ck))));
            }

            List<String> warnings = new ArrayList<>();
            JsonNode w = node.path("extraction_warnings");
            for (int i = 0; i < w.size(); i++) {
                String s = str(w.get(i));
                if (s != null) {
                    warnings.add(s);
                }
            }
            List<Extra> extras = new ArrayList<>();
            JsonNode ex = node.path("extras_not_compared");
            for (int i = 0; i < ex.size(); i++) {
                JsonNode e = ex.get(i);
                if (str(e.path("name")) != null) {
                    extras.add(new Extra(str(e.path("name")), str(e.path("note")), intOrNull(e.path("source").path("page"))));
                }
            }

            List<Flag> sorted = new ArrayList<>(flags);
            sorted.sort(Comparator.comparing(Flag::severity));
            int red = (int) sorted.stream().filter(f -> f.severity() == Severity.RED).count();
            int compliance = known == 0 ? 0 : Math.round(100f * matched / known);
            return new Offer(id, id + ".offer.json",
                    str(insurer.path("name")),
                    shortName(str(insurer.path("name")), id),
                    str(insurer.path("quote_ref")),
                    str(insurer.path("quote_date")),
                    str(insurer.path("status")),
                    excl, incl, perMember, census, outClasses, sorted, red, sorted.size() - red,
                    compliance, false, false, warnings, extras);
        }
    }

    // ------------------------------------------------------------------ io + helpers

    private JsonNode matchRequest(JsonNode offer, List<JsonNode> requests) {
        int classes = offer.path("classes").size();
        Integer members = intOrNull(offer.path("census_in_offer").path("total_members"));
        return requests.stream()
                .min(Comparator.comparing((JsonNode r) -> r.path("census").path("by_class").size() == classes ? 0 : 1)
                        .thenComparing(r -> members == null ? 0 : Math.abs(intOr(r.path("census").path("total_members"), 0) - members)))
                .orElseThrow();
    }

    private java.util.Optional<JsonNode> readIfExists(Path p) {
        if (!Files.isRegularFile(p)) {
            return java.util.Optional.empty();
        }
        try {
            return java.util.Optional.of(json.readTree(Files.readString(p)));
        } catch (IOException | RuntimeException e) {
            return java.util.Optional.empty();
        }
    }

    private static List<Path> listJson(Path dir) {
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(p -> p.getFileName().toString().endsWith(".json")).sorted().toList();
        } catch (IOException e) {
            return List.of();
        }
    }

    private static String fileName(Path p) {
        return p.getFileName().toString();
    }

    private static String stripExt(String f) {
        return f.replaceAll("\\.offer\\.json$", "").replaceAll("\\.json$", "");
    }

    private static Source source(JsonNode node) {
        JsonNode s = node.path("source");
        if (s.isArray()) {
            s = s.size() > 0 ? s.get(0) : s;
        }
        Integer page = intOrNull(s.path("page"));
        String text = str(s.path("text"));
        return page == null && text == null ? null : new Source(page, text);
    }

    private static Double num(JsonNode n) {
        return n == null || !n.isNumber() ? null : n.asDouble();
    }

    private static Integer intOrNull(JsonNode n) {
        return n == null || !n.isNumber() ? null : n.asInt();
    }

    private static int intOr(JsonNode n, int fallback) {
        Integer v = intOrNull(n);
        return v == null ? fallback : v;
    }

    private static String str(JsonNode n) {
        return n == null || n.isMissingNode() || n.isNull() ? null : n.asString();
    }

    private static String textOr(JsonNode n, String fallback) {
        String s = str(n);
        return s == null || s.isBlank() ? fallback : s;
    }

    private static String riyal(double v) {
        return ComparisonService.money((int) round(v)) + " ريال";
    }

    private static String fmtPct(double v) {
        return (v == Math.floor(v) ? String.valueOf((long) v) : String.valueOf(v)) + "%";
    }

    static String shortName(String name, String id) {
        String s = ((name == null ? "" : name) + " " + id).toLowerCase();
        if (s.contains("rajhi") || s.contains("rjh")) return "الراجحي تكافل";
        if (s.contains("medgulf") || s.contains("med_gulf") || s.contains("ميدغلف")) return "ميدغلف";
        if (s.contains("malath") || s.contains("ملاذ")) return "ملاذ";
        if (s.contains("gig") || s.contains("الخليج")) return "GIG";
        if (s.contains("etihad") || s.contains("ethiad") || s.contains("الاتحاد")) return "الاتحاد";
        return name == null ? id : name;
    }

    private static long round(double v) {
        return Math.round(v);
    }
}
