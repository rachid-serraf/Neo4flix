package com.neo4flix.user_service.DTOs;

import com.neo4flix.user_service.model.User;

public record UserResponse(String id, String username, String email, String role, boolean twoFactorEnabled) {
    public static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getUsername(), u.getEmail(), u.getRole(), u.isTwoFactorEnabled());
    }
}