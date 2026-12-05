package com.example.qarin.service;

import com.example.qarin.domain.ClientCompany;
import com.example.qarin.domain.Role;
import com.example.qarin.domain.User;
import com.example.qarin.dto.AuthDtos.*;
import com.example.qarin.repo.ClientCompanyRepository;
import com.example.qarin.repo.UserRepository;
import com.example.qarin.security.JwtService;
import com.example.qarin.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final UserRepository users;
    private final ClientCompanyRepository companies;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    public AuthService(UserRepository users, ClientCompanyRepository companies, PasswordEncoder encoder, JwtService jwt) {
        this.users = users;
        this.companies = companies;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    @Transactional
    public AuthResponse login(LoginRequest req) {
        User u = users.findByEmailIgnoreCase(req.email().trim())
                .filter(x -> encoder.matches(req.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "البريد أو كلمة المرور غير صحيحة"));
        if (!u.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "الحساب موقوف. تواصلوا مع إدارة قارن");
        }
        u.setLastLoginAt(java.time.Instant.now());
        return new AuthResponse(jwt.issue(u.getId(), u.getEmail(), u.getRole().name()), toDto(u));
    }

    /** Accounts are provisioned by Qarin; users replace the initial password after signing in. */
    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest req) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("المستخدم"));
        if (!encoder.matches(req.currentPassword(), u.getPasswordHash())) {
            throw ApiException.badRequest("كلمة المرور الحالية غير صحيحة");
        }
        if (req.currentPassword().equals(req.newPassword())) {
            throw ApiException.badRequest("اختاروا كلمة مرور مختلفة عن الحالية");
        }
        u.setPasswordHash(encoder.encode(req.newPassword()));
        u.setMustChangePassword(false);
    }

    @Transactional(readOnly = true)
    public UserDto me(Long userId) {
        return users.findById(userId).map(this::toDto).orElseThrow(() -> ApiException.notFound("المستخدم"));
    }

    private UserDto toDto(User u) {
        return new UserDto(u.getId(), u.getEmail(), u.getFullName(), u.getRole(),
                u.getCompany() == null ? null : u.getCompany().getId(),
                u.getCompany() == null ? null : u.getCompany().getName(),
                u.getInsurer() == null ? null : u.getInsurer().getId(),
                u.getInsurer() == null ? null : u.getInsurer().getNameAr(),
                Boolean.TRUE.equals(u.getMustChangePassword()));
    }
}
