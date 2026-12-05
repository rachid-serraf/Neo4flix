package com.neo4flix.user_service.service;

import com.neo4flix.user_service.DTOs.LoginRequest;
import com.neo4flix.user_service.DTOs.RegisterRequest;
import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder encoder;

    public User register(RegisterRequest r) {
        String email = r.email().trim().toLowerCase();
        if (users.existsByEmail(email) || users.existsByUsername(r.username())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email or username already in use");
        }
        return users.save(User.builder()
                .username(r.username())
                .email(email)
                .passwordHash(encoder.encode(r.password()))
                .createdAt(Instant.now())
                .build());
    }

    public User authenticate(LoginRequest r) {
        User u = users.findByEmail(r.email().trim().toLowerCase())
                .filter(User::isEnabled)
                .filter(x -> x.getPasswordHash() != null)
                .filter(x -> encoder.matches(r.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
        return u;
    }
}