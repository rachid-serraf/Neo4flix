package com.neo4flix.rating_service.DTOs;

public record RatingSummary(String movieId, Double averageRating, long ratingCount) {}
