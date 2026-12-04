package com.example.qarin.web;

import com.example.qarin.service.CensusService;
import com.example.qarin.service.CensusService.CensusResult;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/** Member list upload: per-class census plus data checks. Employer and broker only. */
@RestController
@RequestMapping("/api/client/census")
public class CensusController {
    private final CensusService census;

    public CensusController(CensusService census) {
        this.census = census;
    }

    @PostMapping(value = "/check", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CensusResult check(@RequestParam("file") MultipartFile file,
                              @RequestParam(value = "asOf", required = false) LocalDate asOf) {
        return census.check(file, asOf);
    }

    @GetMapping("/template")
    public ResponseEntity<byte[]> template() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("قالب_الأعضاء.xlsx", StandardCharsets.UTF_8).build().toString())
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(census.template());
    }
}
