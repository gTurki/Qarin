package com.example.qarin.web;

import com.example.qarin.dto.RfqDtos.HospitalDto;
import com.example.qarin.dto.RfqDtos.InsurerDto;
import com.example.qarin.repo.HospitalRepository;
import com.example.qarin.repo.InsurerRepository;
import com.example.qarin.service.Mappers;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class CatalogController {
    private final HospitalRepository hospitals;
    private final InsurerRepository insurers;

    public CatalogController(HospitalRepository hospitals, InsurerRepository insurers) {
        this.hospitals = hospitals;
        this.insurers = insurers;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP");
    }

    /** The unified provider list every request and quote refers to. */
    @GetMapping("/hospitals")
    public List<HospitalDto> hospitals() {
        return hospitals.findAllByOrderByCityAscNameEnAsc().stream().map(Mappers::hospital).toList();
    }

    @GetMapping("/insurers")
    public List<InsurerDto> insurers() {
        return insurers.findAll().stream().map(Mappers::insurer).toList();
    }
}
