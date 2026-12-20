package com.neo4flix.movie_service.DTOs;

import jakarta.validation.constraints.*;

import java.util.Set;

public record MovieRequest(
        @NotBlank @Size(max = 200) String title,
        @NotNull @Min(1888) @Max(2100) Integer releaseYear,
        @NotEmpty Set<@NotBlank @Size(max = 50) String> genres,
        @Size(max = 2000) String description,
        @Size(max = 500) String posterUrl,
        @Size(max = 500) String backdropUrl,
        @Size(max = 20) String imdbId,
        @Positive Long tmdbId,
        @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$") String releaseDate,
        @Positive @Max(1000) Integer runtime,
        @DecimalMin("0.0") @DecimalMax("10.0") Double tmdbVoteAverage,
        @PositiveOrZero Integer tmdbVoteCount,
        @Size(max = 100) Set<@NotBlank @Size(max = 100) String> sequelOfIds,
        @Size(max = 100) Set<@NotBlank @Size(max = 100) String> prequelOfIds,
        @Size(max = 100) Set<@NotBlank @Size(max = 100) String> sameFranchiseIds) {}
