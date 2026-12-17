package com.neo4flix.user_service.DTOs;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record VerifyTwoFactorRequest(
        @NotBlank String challengeToken,
        @NotBlank @Size(max = 32) String code) {}
