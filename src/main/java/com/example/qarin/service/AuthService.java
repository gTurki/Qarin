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

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User u = users.findByEmailIgnoreCase(req.email().trim())
                .filter(x -> encoder.matches(req.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "البريد أو كلمة المرور غير صحيحة"));
        return new AuthResponse(jwt.issue(u.getId(), u.getEmail(), u.getRole().name()), toDto(u));
    }

    /** Self-service sign-up is for employers only; insurer and regulator accounts are provisioned. */
    @Transactional
    public AuthResponse registerClient(RegisterRequest req) {
        if (users.findByEmailIgnoreCase(req.email().trim()).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "البريد مسجل مسبقاً");
        }
        ClientCompany c = new ClientCompany();
        c.setName(req.companyName());
        c.setCrNumber(req.crNumber());
        c.setSector(req.sector());
        c.setCity(req.city());
        companies.save(c);

        User u = new User();
        u.setEmail(req.email().trim().toLowerCase());
        u.setFullName(req.fullName());
        u.setPasswordHash(encoder.encode(req.password()));
        u.setRole(Role.CLIENT);
        u.setCompany(c);
        users.save(u);
        return new AuthResponse(jwt.issue(u.getId(), u.getEmail(), u.getRole().name()), toDto(u));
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
                u.getInsurer() == null ? null : u.getInsurer().getNameAr());
    }
}
