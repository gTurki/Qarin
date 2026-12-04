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

    @PostMapping("/password")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        auth.changePassword(Me.get().id(), req);
    }

    @GetMapping("/me")
    public UserDto me() {
        return auth.me(Me.get().id());
    }
}
