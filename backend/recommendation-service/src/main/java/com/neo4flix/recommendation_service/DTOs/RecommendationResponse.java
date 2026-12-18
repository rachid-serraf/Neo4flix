package com.neo4flix.recommendation_service.DTOs;

import java.util.List;

public record RecommendationResponse(String movieId, String title, Integer year,
                                     List<String> genres, Double score,
                                     String posterUrl, String backdropUrl, String description,
                                     String releaseDate, Integer runtime,
                                     Double averageRating, Long ratingCount,
                                     String imdbId, Long tmdbId,
                                     Double tmdbVoteAverage, Integer tmdbVoteCount) {}
