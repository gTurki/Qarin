package com.example.qarin.service;

import com.example.qarin.domain.*;
import com.example.qarin.dto.ComparisonDtos.Comparison;
import com.example.qarin.dto.ComparisonDtos.QuoteComparison;
import com.example.qarin.dto.ComparisonDtos.Severity;
import com.example.qarin.dto.InsightDtos.*;
import com.example.qarin.repo.RfqRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Market view. Benefits are open to every participant; prices are only aggregated for the regulator.
 */
@Service
public class InsightsService {
    private final RfqRepository rfqs;
    private final ComparisonService comparisons;

    public InsightsService(RfqRepository rfqs, ComparisonService comparisons) {
        this.rfqs = rfqs;
        this.comparisons = comparisons;
    }

    @Transactional(readOnly = true)
    public MarketInsights market() {
        List<Rfq> published = rfqs.findAll().stream().filter(r -> r.getStatus() != RfqStatus.DRAFT).toList();
        List<RfqClass> classes = published.stream().flatMap(r -> r.getClasses().stream()).toList();
        long members = classes.stream().mapToLong(RfqClass::totalMembers).sum();

        Map<String, Long> rooms = new LinkedHashMap<>();
        for (RoomType t : RoomType.values()) {
            rooms.put(t.getLabelAr(), classes.stream().filter(c -> c.getBenefits().getRoomType() == t).count());
        }
        long chronic = classes.stream().filter(c -> Boolean.TRUE.equals(c.getBenefits().getChronicCovered())).count();

        Map<Hospital, Long> demand = classes.stream().flatMap(c -> c.getHospitals().stream())
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        List<HospitalDemand> top = demand.entrySet().stream()
                .sorted(Map.Entry.<Hospital, Long>comparingByValue().reversed().thenComparing(e -> e.getKey().getId()))
                .limit(10)
                .map(e -> new HospitalDemand(e.getKey().getId(), e.getKey().getNameAr(), e.getKey().getNameEn(), e.getKey().getCity(), e.getValue()))
                .toList();

        return new MarketInsights(published.size(),
                published.stream().filter(r -> r.getStatus() == RfqStatus.OPEN).count(),
                classes.size(), members,
                avg(classes, b -> b.getAnnualLimit()), avg(classes, BenefitSpec::getDentalLimit),
                avg(classes, BenefitSpec::getOpticalLimit), avg(classes, BenefitSpec::getMaternityLimit),
                avg(classes, BenefitSpec::getOpCopayPercent), rooms,
                classes.isEmpty() ? 0 : Math.round(chronic * 1000.0 / classes.size()) / 10.0, top);
    }

    @Transactional(readOnly = true)
    public RegulatorOverview regulator() {
        MarketInsights market = market();
        List<Rfq> published = rfqs.findAll().stream().filter(r -> r.getStatus() != RfqStatus.DRAFT).toList();
        List<QuoteComparison> all = new ArrayList<>();
        Map<Long, String> insurerNames = new HashMap<>();
        for (Rfq r : published) {
            Comparison c = comparisons.build(r);
            all.addAll(c.quotes());
            c.quotes().forEach(q -> insurerNames.put(q.insurer().id(), q.insurer().nameAr()));
        }
        BigDecimal premium = all.stream().map(QuoteComparison::totalPremium).reduce(BigDecimal.ZERO, BigDecimal::add);
        long covered = all.stream().mapToLong(QuoteComparison::coveredMembers).sum();
        long gaps = all.stream().flatMap(q -> q.flags().stream()).filter(f -> f.severity() == Severity.RED).count();

        List<InsurerActivity> insurers = all.stream().collect(Collectors.groupingBy(q -> q.insurer().id())).entrySet().stream()
                .map(e -> new InsurerActivity(e.getKey(), insurerNames.get(e.getKey()), e.getValue().size(),
                        e.getValue().stream().mapToInt(QuoteComparison::complianceScore).average().orElse(0)))
                .sorted(Comparator.comparing(InsurerActivity::quotes).reversed())
                .toList();

        return new RegulatorOverview(market, all.size(),
                published.stream().filter(r -> r.getStatus() == RfqStatus.AWARDED).count(),
                covered == 0 ? BigDecimal.ZERO : premium.divide(BigDecimal.valueOf(covered), 0, RoundingMode.HALF_UP),
                all.stream().mapToInt(QuoteComparison::complianceScore).average().orElse(0),
                gaps, insurers);
    }

    private static Double avg(List<RfqClass> classes, Function<BenefitSpec, Integer> f) {
        OptionalDouble d = classes.stream().map(c -> f.apply(c.getBenefits())).filter(Objects::nonNull).mapToInt(Integer::intValue).average();
        return d.isPresent() ? Math.round(d.getAsDouble() * 10) / 10.0 : null;
    }
}
