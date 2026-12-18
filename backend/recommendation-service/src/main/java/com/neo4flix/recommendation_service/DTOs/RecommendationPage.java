package com.neo4flix.recommendation_service.DTOs;

import java.util.List;

public record RecommendationPage(List<RecommendationResponse> items, int page, int size, long total) {}
