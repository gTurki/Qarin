package com.example.qarin.web;

import com.example.qarin.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

public final class Me {
    private Me() {
    }

    public static CurrentUser get() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CurrentUser user)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "يجب تسجيل الدخول");
        }
        return user;
    }
}
