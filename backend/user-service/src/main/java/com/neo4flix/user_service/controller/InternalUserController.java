package com.neo4flix.user_service.controller;

import com.neo4flix.user_service.DTOs.UserResponse;
import com.neo4flix.user_service.model.User;
import com.neo4flix.user_service.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@RestController
@RequestMapping("/internal/users")
public class InternalUserController {

    private static final String API_KEY_HEADER = "X-Internal-Api-Key";

    private final UserRepository users;
    private final byte[] apiKey;

    public InternalUserController(UserRepository users, @Value("${internal.api-key}") String apiKey) {
        this.users = users;
        this.apiKey = apiKey.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/{id}")
    public UserResponse get(@RequestHeader(value = API_KEY_HEADER, required = false) String key,
                            @PathVariable String id) {
        if (!isValid(key)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return users.findById(id)
                .filter(User::isEnabled)
                .map(UserResponse::from)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private boolean isValid(String key) {
        return key != null && MessageDigest.isEqual(key.getBytes(StandardCharsets.UTF_8), apiKey);
    }
}
