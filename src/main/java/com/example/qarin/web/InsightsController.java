package com.example.qarin.web;

import com.example.qarin.dto.AiDtos.AiStatus;
import com.example.qarin.dto.InsightDtos.MarketInsights;
import com.example.qarin.dto.InsightDtos.RegulatorOverview;
import com.example.qarin.service.AiService;
import com.example.qarin.service.InsightsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class InsightsController {
    private final InsightsService insights;
    private final AiService ai;

    public InsightsController(InsightsService insights, AiService ai) {
        this.insights = insights;
        this.ai = ai;
    }

    /** Benefit levels only, no prices: open to every signed-in participant. */
    @GetMapping("/insights/market")
    public MarketInsights market() {
        Me.get();
        return insights.market();
    }

    @GetMapping("/regulator/overview")
    public RegulatorOverview regulator() {
        return insights.regulator();
    }

    @GetMapping("/ai/status")
    public AiStatus aiStatus() {
        Me.get();
        return ai.status();
    }
}
