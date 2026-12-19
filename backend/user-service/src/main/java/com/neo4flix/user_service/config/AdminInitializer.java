package com.neo4flix.user_service.config;

import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
@RequiredArgsConstructor
public class AdminInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminInitializer.class);

    private final UserRepository users;
    private final PasswordEncoder encoder;

    @Value("${admin.username:rserraf}")
    private String username;

    @Value("${admin.email:rserraf@neo4flix.local}")
    private String email;

    @Value("${admin.password:Rserraf123$}")
    private String password;

    @Override
    public void run(ApplicationArguments args) {
        String normalizedEmail = email.trim().toLowerCase();
        try {
            if (users.existsByEmail(normalizedEmail) || users.existsByUsername(username)) {
                return;
            }
            users.save(User.builder()
                    .username(username)
                    .email(normalizedEmail)
                    .passwordHash(encoder.encode(password))
                    .role("ADMIN")
                    .enabled(true)
                    .createdAt(Instant.now())
                    .build());
            log.info("Created default admin user '{}' ({})", username, normalizedEmail);
        } catch (RuntimeException e) {
            log.warn("Could not create the default admin user: {}", e.getMessage());
        }
    }
}
