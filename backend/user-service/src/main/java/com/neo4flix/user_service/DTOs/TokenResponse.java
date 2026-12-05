package com.neo4flix.user_service.DTOs;

public record TokenResponse(String token, String tokenType, long expiresIn) {}