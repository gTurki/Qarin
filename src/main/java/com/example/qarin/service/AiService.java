package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.AiDtos.*;
import com.example.qarin.dto.ComparisonDtos.Comparison;
import com.example.qarin.dto.ComparisonDtos.Flag;
import com.example.qarin.dto.ComparisonDtos.QuoteComparison;
import com.example.qarin.dto.ComparisonDtos.Severity;
import com.example.qarin.security.CurrentUser;
import com.example.qarin.web.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Bridge to the team's AI model service (contract in docs/AI_INTEGRATION.md).
 * Every feature has a deterministic fallback, so the demo works offline.
 */
@Service
public class AiService {
    private static final Logger log = LoggerFactory.getLogger(AiService.class);

    private final String modelUrl;
    private final RestClient client;
    private final ObjectProvider<ChatModel> claude;
    private final QuoteService quoteService;
    private final ComparisonService comparisonService;

    public AiService(@Value("${qarin.ai.model-service-url:}") String modelUrl,
                     @Value("${qarin.ai.timeout-seconds:30}") int timeoutSeconds,
                     ObjectProvider<ChatModel> claude, QuoteService quoteService, ComparisonService comparisonService) {
        this.modelUrl = modelUrl == null ? "" : modelUrl.replaceAll("/+$", "");
        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(Duration.ofSeconds(3));
        rf.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
        this.client = RestClient.builder().requestFactory(rf).build();
        this.claude = claude;
        this.quoteService = quoteService;
        this.comparisonService = comparisonService;
    }

    public AiStatus status() {
        boolean reachable = false;
        if (!modelUrl.isEmpty()) {
            try {
                client.get().uri(modelUrl + "/health").retrieve().toBodilessEntity();
                reachable = true;
            } catch (RuntimeException e) {
                log.debug("Model service not reachable: {}", e.getMessage());
            }
        }
        return new AiStatus(!modelUrl.isEmpty(), reachable, claude.getIfAvailable() != null);
    }

    // ---------------------------------------------------------------- pricing (smart underwriting)

    /** Suggested rates for an insurer, from the team model when available. */
    @Transactional(readOnly = true)
    public PriceSuggestion suggestPrice(CurrentUser me, Long rfqId) {
        Rfq rfq = quoteService.visibleRfq(rfqId, QuoteService.requireInsurer(me));
        Map<String, Object> payload = pricingPayload(rfq);
        if (!modelUrl.isEmpty()) {
            try {
                ModelPriceResponse res = client.post().uri(modelUrl + "/v1/price")
                        .contentType(MediaType.APPLICATION_JSON).body(payload)
                        .retrieve().body(ModelPriceResponse.class);
                if (res != null && res.classes() != null && !res.classes().isEmpty()) {
                    Map<Long, String> names = rfq.getClasses().stream().collect(Collectors.toMap(RfqClass::getId, RfqClass::getName));
                    List<ClassPriceSuggestion> out = res.classes().stream().map(c -> new ClassPriceSuggestion(
                            c.rfqClassId(), names.get(c.rfqClassId()), c.rateEmployee(), c.rateSpouse(), c.rateChild(), c.rateSenior())).toList();
                    return new PriceSuggestion("MODEL", out, res.explanation());
                }
            } catch (RuntimeException e) {
                log.warn("Model pricing failed, using heuristic: {}", e.getMessage());
            }
        }
        return heuristicPrice(rfq);
    }

    record ModelClassRate(Long rfqClassId, BigDecimal rateEmployee, BigDecimal rateSpouse,
                          BigDecimal rateChild, BigDecimal rateSenior) {
    }

    record ModelPriceResponse(List<ModelClassRate> classes, String explanation) {
    }

    private static Map<String, Object> pricingPayload(Rfq rfq) {
        List<Map<String, Object>> classes = new ArrayList<>();
        for (RfqClass c : rfq.getClasses()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("rfqClassId", c.getId());
            m.put("name", c.getName());
            m.put("benefits", c.getBenefits());
            m.put("hospitals", c.getHospitals().stream().map(h -> Map.of(
                    "id", h.getId(), "nameEn", h.getNameEn(), "city", h.getCity(), "tier", h.getTier() == null ? 3 : h.getTier())).toList());
            m.put("census", Map.of("employees", c.getEmployees(), "spouses", c.getSpouses(),
                    "children", c.getChildren(), "seniors", c.getSeniors()));
            classes.add(m);
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("rfqId", rfq.getId());
        payload.put("sector", rfq.getCompany().getSector());
        payload.put("city", rfq.getCompany().getCity());
        payload.put("classes", classes);
        return payload;
    }

    /** Transparent rule-of-thumb rates: base cost scaled by room, provider tier and sub-limits. */
    static PriceSuggestion heuristicPrice(Rfq rfq) {
        List<ClassPriceSuggestion> out = new ArrayList<>();
        for (RfqClass c : rfq.getClasses()) {
            BenefitSpec b = c.getBenefits();
            double base = 4000;
            base *= switch (b.getRoomType() == null ? RoomType.SHARED : b.getRoomType()) {
                case WARD -> 0.6;
                case SHARED -> 0.75;
                case SEMI_PRIVATE -> 1.05;
                case PRIVATE -> 1.45;
                case SUITE -> 2.1;
            };
            double avgTier = c.getHospitals().stream().mapToInt(h -> h.getTier() == null ? 3 : h.getTier()).average().orElse(3);
            base *= 1 + (3 - avgTier) * 0.28;
            base += nz(b.getDentalLimit()) * 0.09 + nz(b.getOpticalLimit()) * 0.12;
            base *= 1 - Math.min(nz(b.getOpCopayPercent()), 30) / 100.0 * 0.6;
            if (Boolean.TRUE.equals(b.getWorldwideEmergency())) base *= 1.05;
            double spouse = base * 1.55 + nz(b.getMaternityLimit()) * 0.03;
            out.add(new ClassPriceSuggestion(c.getId(), c.getName(), r(base), r(spouse), r(base * 0.8), r(base * 3.4)));
        }
        return new PriceSuggestion("HEURISTIC", out,
                "تقدير مبدئي بقواعد ثابتة: تكلفة أساسية معدلة حسب نوع الغرفة ومستوى المستشفيات وحدود الأسنان والنظارات ونسبة التحمل. "
                        + "يُستبدل تلقائياً بنموذج الذكاء الاصطناعي عند ربطه.");
    }

    // ---------------------------------------------------------------- comparison summary

    @Transactional(readOnly = true)
    public Summary summarize(CurrentUser me, Long rfqId) {
        Comparison c = comparisonService.forClient(me, rfqId);
        if (c.quotes().isEmpty()) {
            return new Summary("RULES", "لم تصل عروض بعد.");
        }
        if (!modelUrl.isEmpty()) {
            try {
                Summary s = client.post().uri(modelUrl + "/v1/summarize").contentType(MediaType.APPLICATION_JSON)
                        .body(c).retrieve().body(Summary.class);
                if (s != null && s.textAr() != null && !s.textAr().isBlank()) {
                    return new Summary("MODEL", s.textAr());
                }
            } catch (RuntimeException e) {
                log.warn("Model summary failed: {}", e.getMessage());
            }
        }
        ChatModel chat = claude.getIfAvailable();
        String rules = rulesSummary(c);
        if (chat != null) {
            try {
                String prompt = "أنت مستشار تأمين صحي محايد. لخّص المقارنة التالية لصاحب العمل في 5 نقاط قصيرة بالعربية، "
                        + "واذكر العرض الموصى به وسبب ذلك وأي نقص في المستشفيات أو المنافع. لا تخترع أرقاماً.\n\n" + rules;
                return new Summary("CLAUDE", chat.call(prompt));
            } catch (RuntimeException e) {
                log.warn("Claude summary failed: {}", e.getMessage());
            }
        }
        return new Summary("RULES", rules);
    }

    static String rulesSummary(Comparison c) {
        StringBuilder sb = new StringBuilder();
        sb.append("• ").append(c.headlineAr()).append('\n');
        for (QuoteComparison q : c.quotes()) {
            sb.append("• ").append(q.insurer().nameAr()).append(": إجمالي ")
                    .append(ComparisonService.money(q.totalWithVat().setScale(0, java.math.RoundingMode.HALF_UP).intValue())).append(" ريال شامل الضريبة، ")
                    .append(ComparisonService.money(q.perMember().setScale(0, java.math.RoundingMode.HALF_UP).intValue())).append(" ريال للعضو، مطابقة ")
                    .append(q.complianceScore()).append("%");
            List<Flag> red = q.flags().stream().filter(f -> f.severity() == Severity.RED).toList();
            if (red.isEmpty()) {
                sb.append(" - بدون نواقص جوهرية");
            } else {
                sb.append(" - نواقص: ").append(red.stream().limit(3).map(f -> (f.className() == null ? "" : f.className() + ": ") + f.messageAr()).collect(Collectors.joining("، ")));
            }
            sb.append('\n');
        }
        return sb.toString().trim();
    }

    // ---------------------------------------------------------------- PDF extraction

    /** Sends a quotation PDF to the model service and returns its structured draft as-is. */
    public Map<String, Object> extract(MultipartFile file) {
        if (modelUrl.isEmpty()) {
            // Offline prototype: accept the document; the offer is recorded against the requested benefits and hospitals.
            return Map.of("fallback", true, "fileName", Optional.ofNullable(file.getOriginalFilename()).orElse("quote.pdf"));
        }
        try {
            LinkedMultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
            String name = Optional.ofNullable(file.getOriginalFilename()).orElse("quote.pdf");
            form.add("file", new ByteArrayResource(file.getBytes()) {
                @Override
                public String getFilename() {
                    return name;
                }
            });
            @SuppressWarnings("unchecked")
            Map<String, Object> res = client.post().uri(modelUrl + "/v1/extract-quote")
                    .contentType(MediaType.MULTIPART_FORM_DATA).body(form).retrieve().body(Map.class);
            return res;
        } catch (IOException | RuntimeException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "تعذر استخراج العرض: " + e.getMessage());
        }
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }

    private static BigDecimal r(double v) {
        return BigDecimal.valueOf(v).setScale(-1, RoundingMode.HALF_UP).setScale(0, RoundingMode.UNNECESSARY);
    }
}
