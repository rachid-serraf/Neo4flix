package com.neo4flix.user_service.controller;

import com.neo4flix.user_service.DTOs.LoginRequest;
import com.neo4flix.user_service.DTOs.RegisterRequest;
import com.neo4flix.user_service.DTOs.TokenResponse;
import com.neo4flix.user_service.DTOs.UserResponse;
import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import com.neo4flix.user_service.security.JwtService;
import com.neo4flix.user_service.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService auth;
    private final JwtService jwt;
    private final UserRepository users;

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest req) {
        return UserResponse.from(auth.register(req));
    }

    @PostMapping("/auth/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest req) {
        User u = auth.authenticate(req);
        return new TokenResponse(jwt.generate(u), "Bearer", jwt.expiresInSeconds());
    }

    @GetMapping("/me")
    public UserResponse me(Authentication authentication) {
        return users.findById((String) authentication.getPrincipal())
                .map(UserResponse::from)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
