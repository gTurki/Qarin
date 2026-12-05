package com.example.qarin.web;

import com.example.qarin.dto.AdminDtos.*;
import com.example.qarin.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Platform admin only (secured by role in SecurityConfig). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminService admin;

    public AdminController(AdminService admin) {
        this.admin = admin;
    }

    @GetMapping("/stats")
    public AdminStats stats() {
        return admin.stats();
    }

    @GetMapping("/users")
    public List<AdminUser> users() {
        return admin.users();
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public IssuedPassword create(@Valid @RequestBody CreateUserRequest req) {
        return admin.create(req);
    }

    @PostMapping("/users/{id}/reset-password")
    public IssuedPassword resetPassword(@PathVariable Long id) {
        return admin.resetPassword(id);
    }

    @PostMapping("/users/{id}/active")
    public AdminUser setActive(@PathVariable Long id, @Valid @RequestBody SetActiveRequest req) {
        return admin.setActive(Me.get().id(), id, req.active());
    }

    @GetMapping("/companies")
    public List<AdminCompany> companies() {
        return admin.companies();
    }

    @GetMapping("/insurers")
    public List<AdminInsurer> insurers() {
        return admin.insurers();
    }

    @GetMapping("/rfqs")
    public List<AdminRfq> rfqs() {
        return admin.rfqs();
    }

    @PostMapping("/rfqs/{id}/close")
    public AdminRfq close(@PathVariable Long id) {
        return admin.close(id);
    }
}
