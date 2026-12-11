package com.neo4flix.rating_service.DTOs;

import java.util.List;

public record RatingPage(List<RatingResponse> items, int page, int size, long total) {}
