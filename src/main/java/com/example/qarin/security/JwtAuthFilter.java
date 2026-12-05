package com.example.qarin.security;

import com.example.qarin.domain.User;
import com.example.qarin.repo.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final UserRepository users;

    public JwtAuthFilter(JwtService jwtService, UserRepository users) {
        this.jwtService = jwtService;
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            try {
                Long userId = jwtService.verify(header.substring(7));
                CurrentUser principal = load(userId);
                if (principal != null) {
                    var auth = new UsernamePasswordAuthenticationToken(principal, null, principal.authorities());
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (RuntimeException ignored) {
                // Invalid or expired token: continue unauthenticated, protected routes answer 401.
            }
        }
        chain.doFilter(request, response);
    }

    protected CurrentUser load(Long userId) {
        return users.findById(userId).filter(User::isEnabled).map(u -> new CurrentUser(
                u.getId(), u.getEmail(), u.getFullName(), u.getRole(),
                u.getCompany() == null ? null : u.getCompany().getId(),
                u.getInsurer() == null ? null : u.getInsurer().getId())).orElse(null);
    }
}
