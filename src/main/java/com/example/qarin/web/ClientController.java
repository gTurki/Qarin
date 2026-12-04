package com.example.qarin.web;

import com.example.qarin.dto.AiDtos.Summary;
import com.example.qarin.dto.ComparisonDtos.Comparison;
import com.example.qarin.dto.RfqDtos.RfqDto;
import com.example.qarin.dto.RfqDtos.RfqRequest;
import com.example.qarin.service.AiService;
import com.example.qarin.service.ComparisonService;
import com.example.qarin.service.RfqService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/client/rfqs")
public class ClientController {
    private final RfqService rfqs;
    private final ComparisonService comparisons;
    private final AiService ai;

    public ClientController(RfqService rfqs, ComparisonService comparisons, AiService ai) {
        this.rfqs = rfqs;
        this.comparisons = comparisons;
        this.ai = ai;
    }

    @GetMapping
    public List<RfqDto> list() {
        return rfqs.listMine(Me.get());
    }

    @PostMapping
    public RfqDto create(@Valid @RequestBody RfqRequest req, @RequestParam(defaultValue = "false") boolean publish) {
        return rfqs.create(Me.get(), req, publish);
    }

    @GetMapping("/{id}")
    public RfqDto get(@PathVariable Long id) {
        return rfqs.get(Me.get(), id);
    }

    @PutMapping("/{id}")
    public RfqDto update(@PathVariable Long id, @Valid @RequestBody RfqRequest req) {
        return rfqs.update(Me.get(), id, req);
    }

    @PostMapping("/{id}/publish")
    public RfqDto publish(@PathVariable Long id) {
        return rfqs.publish(Me.get(), id);
    }

    @PostMapping("/{id}/close")
    public RfqDto close(@PathVariable Long id) {
        return rfqs.close(Me.get(), id);
    }

    @PostMapping("/{id}/classes/{classId}/pick/{quoteId}")
    public RfqDto pick(@PathVariable Long id, @PathVariable Long classId, @PathVariable Long quoteId) {
        return rfqs.pick(Me.get(), id, classId, quoteId);
    }

    public record NegotiationRequest(String note) {
    }

    @PostMapping("/{id}/quotes/{quoteId}/negotiate")
    public RfqDto negotiate(@PathVariable Long id, @PathVariable Long quoteId, @RequestBody(required = false) NegotiationRequest req) {
        return rfqs.negotiate(Me.get(), id, quoteId, req == null ? null : req.note());
    }

    @DeleteMapping("/{id}/classes/{classId}/pick")
    public RfqDto unpick(@PathVariable Long id, @PathVariable Long classId) {
        return rfqs.unpick(Me.get(), id, classId);
    }

    @PostMapping("/{id}/award/{quoteId}")
    public RfqDto award(@PathVariable Long id, @PathVariable Long quoteId) {
        return rfqs.award(Me.get(), id, quoteId);
    }

    @GetMapping("/{id}/comparison")
    public Comparison comparison(@PathVariable Long id) {
        return comparisons.forClient(Me.get(), id);
    }

    @GetMapping("/{id}/summary")
    public Summary summary(@PathVariable Long id) {
        return ai.summarize(Me.get(), id);
    }
}
