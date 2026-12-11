package com.neo4flix.rating_service.DTOs;

import java.time.Instant;

public record RatingResponse(String movieId, String title, String posterUrl, double value, Instant timestamp) {}
