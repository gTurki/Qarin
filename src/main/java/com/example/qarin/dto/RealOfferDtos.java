package com.example.qarin.dto;

import java.util.List;
import java.util.Map;

/**
 * Comparison of real insurer quotations extracted by the AI module (ai/output/*.offer.json)
 * against the company requests in ai/schema and ai/client2.
 */
public final class RealOfferDtos {

    private RealOfferDtos() {
    }

    /** MATCH, BETTER, WORSE, MISSING (explicitly not covered or not priced), UNKNOWN (not stated: needs confirmation), NA (not requested). */
    public enum CellStatus { MATCH, BETTER, WORSE, MISSING, UNKNOWN, NA }

    public enum Severity { RED, ORANGE }

    public record Source(Integer page, String text) {
    }

    public record Cell(String required, String offered, CellStatus status, Source source) {
    }

    public record Row(String label, Map<String, Cell> byOffer) {
    }

    public record Flag(Severity severity, String className, String messageAr) {
    }

    public record CensusCheck(boolean stale, Integer offerMembers, Integer requestMembers, String messageAr) {
    }

    public record OfferClass(String key, String rawName, String network, Map<String, Double> rates, Double classTotal) {
    }

    public record Extra(String name, String note, Integer page) {
    }

    public record Offer(
            String id,
            String file,
            String insurer,
            String insurerShort,
            String quoteRef,
            String quoteDate,
            String status,
            Double totalExclVat,
            Double totalInclVat,
            Double perMember,
            CensusCheck census,
            List<OfferClass> classes,
            List<Flag> flags,
            int redCount,
            int orangeCount,
            int compliance,
            boolean cheapest,
            boolean recommended,
            List<String> warnings,
            List<Extra> extras) {
    }

    public record ClassMatrix(String key, String label, int members, Map<String, Integer> census, List<Row> rows) {
    }

    public record Request(
            String id,
            String companyName,
            String sector,
            int members,
            List<String> categories,
            List<Offer> offers,
            List<ClassMatrix> classes,
            String headlineAr) {
    }

    public record Overview(String sourceAr, List<Request> requests) {
    }
}
