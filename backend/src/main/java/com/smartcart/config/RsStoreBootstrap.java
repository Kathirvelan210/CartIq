package com.smartcart.config;

import com.smartcart.repository.UserRepository;
import com.smartcart.service.AuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import java.util.Locale;

@Component
@Order(90)
public class RsStoreBootstrap implements ApplicationRunner {
    private final UserRepository users;
    private final AuthService auth;
    private final String email,password;
    private final boolean usePreset;
    public RsStoreBootstrap(UserRepository users,AuthService auth,@Value("${RS_SUPER_ADMIN_EMAIL:}") String email,
        @Value("${RS_SUPER_ADMIN_PASSWORD:}") String password, Environment environment){
        this.users=users;this.auth=auth;this.email=email.strip().toLowerCase(Locale.ROOT);this.password=password;
        boolean local=environment.acceptsProfiles(Profiles.of("(local | mysql-local) & !prod"));
        this.usePreset=environment.getProperty("RS_ENABLE_TEAM_LOGIN",Boolean.class,local);
    }
    public void run(ApplicationArguments args){
        if(users.existsByRole("super_admin"))return;
        if(email.isEmpty() && password.isEmpty()){
            if(usePreset && users.count()==0){
                try {
                    auth.createInitialOwner();
                } catch (DataIntegrityViolationException e) {
                    // Another instance can finish provisioning the same database first.
                    if(!users.existsByRole("super_admin"))throw e;
                }
            }
            return;
        }
        var existing=users.findByEmail(email);
        if(existing.isPresent()){
            if(!"super_admin".equals(existing.get().role))throw new IllegalStateException("Choose an unused email for the RS Store super admin.");
            return;
        }
        auth.createStaff("RS Store owner",email,password,"super_admin");
    }
}

