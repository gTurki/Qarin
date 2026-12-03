package com.example.qarin.web;

import com.example.qarin.dto.AuthDtos.*;
import com.example.qarin.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        return auth.login(req);
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        return auth.registerClient(req);
    }

    @GetMapping("/me")
    public UserDto me() {
        return auth.me(Me.get().id());
    }
}
