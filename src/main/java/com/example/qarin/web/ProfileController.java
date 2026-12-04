package com.example.qarin.web;

import com.example.qarin.domain.ClientCompany;
import com.example.qarin.repo.ClientCompanyRepository;
import com.example.qarin.service.RfqService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** The employer's company profile: entered once and reused by every request. */
@RestController
@RequestMapping("/api/client/profile")
public class ProfileController {
    private final ClientCompanyRepository companies;

    public ProfileController(ClientCompanyRepository companies) {
        this.companies = companies;
    }

    public record ProfileRequest(@NotBlank String name,
                                 @NotBlank @Pattern(regexp = "\\d{10}", message = "رقم السجل التجاري 10 أرقام") String crNumber,
                                 @NotBlank String sector, @NotBlank String city, LocalDate foundedOn) {
    }

    /** ageMonths and requiredClaimsMonths drive the claims-history rule (30 months, or since founding). */
    public record Profile(Long id, String name, String crNumber, String sector, String city, LocalDate foundedOn,
                          long ageMonths, long requiredClaimsMonths, boolean exemptFromThirtyMonths, boolean complete) {
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Profile get() {
        return view(company());
    }

    @PutMapping
    @Transactional
    public Profile update(@Valid @RequestBody ProfileRequest req) {
        ClientCompany c = company();
        if (req.foundedOn() != null && req.foundedOn().isAfter(LocalDate.now())) {
            throw ApiException.badRequest("تاريخ التأسيس لا يمكن أن يكون في المستقبل");
        }
        c.setName(req.name().trim());
        c.setCrNumber(req.crNumber().trim());
        c.setSector(req.sector().trim());
        c.setCity(req.city().trim());
        c.setFoundedOn(req.foundedOn());
        return view(c);
    }

    private ClientCompany company() {
        Long id = Me.get().companyId();
        if (id == null) throw ApiException.forbidden();
        return companies.findById(id).orElseThrow(() -> ApiException.notFound("الشركة"));
    }

    static Profile view(ClientCompany c) {
        LocalDate today = LocalDate.now();
        long age = c.getFoundedOn() == null ? 0 : ChronoUnit.MONTHS.between(c.getFoundedOn(), today);
        long required = RfqService.requiredClaimsMonths(c.getFoundedOn(), today);
        boolean complete = c.getCrNumber() != null && c.getSector() != null && c.getCity() != null && c.getFoundedOn() != null;
        return new Profile(c.getId(), c.getName(), c.getCrNumber(), c.getSector(), c.getCity(), c.getFoundedOn(),
                age, required, c.getFoundedOn() != null && age < 30, complete);
    }
}
