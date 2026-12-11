package com.neo4flix.rating_service.DTOs;

import java.time.Instant;

public record WatchlistEntry(String movieId, String title, String posterUrl, Instant addedAt) {}
