package com.neo4flix.movie_service.DTOs;

import jakarta.validation.constraints.*;

import java.util.Set;

public record MovieRequest(
        @NotBlank @Size(max = 200) String title,
        @NotNull @Min(1888) @Max(2100) Integer releaseYear,
        @NotEmpty Set<@NotBlank @Size(max = 50) String> genres) {}