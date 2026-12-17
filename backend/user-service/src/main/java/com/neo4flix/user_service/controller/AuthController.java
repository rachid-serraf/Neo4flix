package com.neo4flix.user_service.controller;

import com.neo4flix.user_service.DTOs.LoginRequest;
import com.neo4flix.user_service.DTOs.RegisterRequest;
import com.neo4flix.user_service.DTOs.TokenResponse;
import com.neo4flix.user_service.DTOs.TwoFactorChallengeResponse;
import com.neo4flix.user_service.DTOs.UserResponse;
import com.neo4flix.user_service.DTOs.VerifyTwoFactorRequest;
import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import com.neo4flix.user_service.security.JwtService;
import com.neo4flix.user_service.service.AuthService;
import com.neo4flix.user_service.service.TwoFactorService;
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
    private final TwoFactorService twoFactor;
    private final JwtService jwt;
    private final UserRepository users;

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest req) {
        return UserResponse.from(auth.register(req));
    }

    @PostMapping("/auth/login")
    public Object login(@Valid @RequestBody LoginRequest req) {
        User u = auth.authenticate(req);
        if (u.isTwoFactorEnabled()) {
            return new TwoFactorChallengeResponse(true, jwt.generateTwoFactorChallenge(u));
        }
        return new TokenResponse(jwt.generate(u), "Bearer", jwt.expiresInSeconds());
    }

    @PostMapping("/auth/2fa/verify")
    public TokenResponse verifyTwoFactor(@Valid @RequestBody VerifyTwoFactorRequest req) {
        String userId;
        try {
            userId = jwt.parseTwoFactorChallenge(req.challengeToken());
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired challenge");
        }
        User u = twoFactor.verifyLogin(userId, req.code());
        return new TokenResponse(jwt.generate(u), "Bearer", jwt.expiresInSeconds());
    }

    @GetMapping("/me")
    public UserResponse me(Authentication authentication) {
        return users.findById((String) authentication.getPrincipal())
                .map(UserResponse::from)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
