package com.smartcart.config;

import com.smartcart.repository.UserRepository;
import com.smartcart.service.AuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.stereotype.Component;
import java.util.Locale;

@Component
public class RsStoreBootstrap implements ApplicationRunner {
    private final UserRepository users;
    private final AuthService auth;
    private final String email,password;
    public RsStoreBootstrap(UserRepository users,AuthService auth,@Value("${RS_SUPER_ADMIN_EMAIL:}") String email,
        @Value("${RS_SUPER_ADMIN_PASSWORD:}") String password){
        this.users=users;this.auth=auth;this.email=email.strip().toLowerCase(Locale.ROOT);this.password=password;
    }
    public void run(ApplicationArguments args){
        if((email.isEmpty() && password.isEmpty()) || users.existsByRole("super_admin"))return;
        var existing=users.findByEmail(email);
        if(existing.isPresent()){
            if(!"super_admin".equals(existing.get().role))throw new IllegalStateException("Choose an unused email for the RS Store super admin.");
            return;
        }
        auth.createStaff("RS Store owner",email,password,"super_admin");
    }
}

