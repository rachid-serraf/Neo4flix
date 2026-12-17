package com.neo4flix.user_service.DTOs;

public record TwoFactorSetupResponse(String secret, String otpauthUri, String qrCode) {}
