package com.example.qarin.web;

import com.example.qarin.dto.RealOfferDtos.Overview;
import com.example.qarin.service.RealOffersService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Real quotations extracted by the AI module, compared with the company requests. Client and broker only (prices). */
@RestController
public class RealOffersController {
    private final RealOffersService service;

    public RealOffersController(RealOffersService service) {
        this.service = service;
    }

    @GetMapping("/api/client/real-offers")
    public Overview overview() {
        return service.overview();
    }
}
