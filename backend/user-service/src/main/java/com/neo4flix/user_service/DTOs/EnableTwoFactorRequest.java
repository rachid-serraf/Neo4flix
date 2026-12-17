package com.neo4flix.user_service.DTOs;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EnableTwoFactorRequest(@NotBlank @Size(max = 32) String code) {}
