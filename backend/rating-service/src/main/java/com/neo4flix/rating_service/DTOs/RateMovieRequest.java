package com.neo4flix.rating_service.DTOs;

import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;

public record RateMovieRequest(@NotBlank String movieId, BigDecimal value) {}
