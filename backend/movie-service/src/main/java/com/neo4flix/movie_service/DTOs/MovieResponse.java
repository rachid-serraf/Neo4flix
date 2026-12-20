package com.neo4flix.movie_service.DTOs;

import java.util.List;

public record MovieResponse(String id, String title, Integer releaseYear,
                            List<String> genres, Double averageRating, long ratingCount,
                            String description, String posterUrl, String backdropUrl,
                            String imdbId, Long tmdbId, String releaseDate, Integer runtime,
                            Double tmdbVoteAverage, Integer tmdbVoteCount,
                            List<MovieLink> sequelOf, List<MovieLink> prequelOf,
                            List<MovieLink> sameFranchise) {}
