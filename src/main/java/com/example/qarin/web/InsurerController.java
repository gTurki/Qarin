package com.example.qarin.web;

import com.example.qarin.dto.AiDtos.PriceSuggestion;
import com.example.qarin.dto.QuoteDtos.QuoteDto;
import com.example.qarin.dto.QuoteDtos.QuoteRequest;
import com.example.qarin.dto.RfqDtos.RfqDto;
import com.example.qarin.service.AiService;
import com.example.qarin.service.QuoteService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/insurer")
public class InsurerController {
    private final QuoteService quotes;
    private final AiService ai;
    private final com.example.qarin.service.InsurerFilesService files;

    public InsurerController(QuoteService quotes, AiService ai, com.example.qarin.service.InsurerFilesService files) {
        this.files = files;
        this.quotes = quotes;
        this.ai = ai;
    }

    @GetMapping("/rfqs")
    public List<RfqDto> marketplace() {
        return quotes.marketplace(Me.get());
    }

    @GetMapping("/rfqs/{id}")
    public RfqDto rfq(@PathVariable Long id) {
        return quotes.rfq(Me.get(), id);
    }

    @PostMapping("/rfqs/{id}/start-pricing")
    public RfqDto startPricing(@PathVariable Long id) {
        return quotes.startPricing(Me.get(), id);
    }

    @GetMapping("/rfqs/{id}/claims")
    public com.example.qarin.web.ClaimsController.ClaimsSummary claims(@PathVariable Long id) {
        return quotes.claims(Me.get(), id);
    }

    /** census | claims | template, as xlsx; only after the insurer committed to price the request. */
    @GetMapping("/rfqs/{id}/files/{kind}")
    public org.springframework.http.ResponseEntity<byte[]> file(@PathVariable Long id, @PathVariable String kind) {
        var f = files.file(Me.get(), id, kind);
        return org.springframework.http.ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, org.springframework.http.ContentDisposition.attachment()
                        .filename(f.name(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(f.bytes());
    }

    @GetMapping("/pricing")
    public List<RfqDto> pricing() {
        return quotes.pricing(Me.get());
    }

    @GetMapping("/rfqs/{id}/quote")
    public QuoteDto myQuote(@PathVariable Long id) {
        return quotes.myQuoteFor(Me.get(), id);
    }

    @PostMapping("/rfqs/{id}/quote")
    public QuoteDto submit(@PathVariable Long id, @Valid @RequestBody QuoteRequest req) {
        return quotes.submit(Me.get(), id, req);
    }

    @PostMapping("/rfqs/{id}/withdraw")
    public QuoteDto withdraw(@PathVariable Long id) {
        return quotes.withdraw(Me.get(), id);
    }

    @GetMapping("/rfqs/{id}/price-suggestion")
    public PriceSuggestion suggest(@PathVariable Long id) {
        return ai.suggestPrice(Me.get(), id);
    }

    @PostMapping(value = "/extract", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> extract(@RequestParam("file") MultipartFile file) {
        return ai.extract(file);
    }

    @GetMapping("/quotes")
    public List<QuoteDto> myQuotes() {
        return quotes.myQuotes(Me.get());
    }
}
