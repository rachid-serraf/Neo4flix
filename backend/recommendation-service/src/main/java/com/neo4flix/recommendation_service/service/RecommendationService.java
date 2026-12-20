package com.neo4flix.recommendation_service.service;

import com.neo4flix.recommendation_service.DTOs.RecommendationPage;
import com.neo4flix.recommendation_service.DTOs.RecommendationResponse;
import com.neo4flix.recommendation_service.repository.RecommendationRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RecommendationService {

    private static final double MIN_RATING = 3.5;
    private static final int MIN_RATINGS = 20;

    private final RecommendationRepository repository;
    private final double coldStartConfidence;

    public RecommendationService(RecommendationRepository repository,
                                 @Value("${recommendation.cold-start.confidence:50}") double coldStartConfidence) {
        this.repository = repository;
        this.coldStartConfidence = coldStartConfidence;
    }

    public RecommendationPage personalized(String userId, int page, int size) {
        int skip = page * size;
        RecommendationPage hybrid = repository.hybridPage(userId, page, size, skip, MIN_RATING);
        if (hybrid.total() > 0 || page > 0) return hybrid;

        RecommendationPage cold = repository.coldStartPage(userId, 0, size, 0, MIN_RATINGS, coldStartConfidence);
        List<RecommendationResponse> items = cold.items();
        if (items.isEmpty()) return hybrid;

        Map<String, RecommendationResponse> merged = new LinkedHashMap<>();
        for (RecommendationResponse item : hybrid.items()) merged.put(item.movieId(), item);
        for (RecommendationResponse item : items) {
            if (merged.size() >= size) break;
            merged.putIfAbsent(item.movieId(), item);
        }
        return new RecommendationPage(new ArrayList<>(merged.values()), page, size, cold.total());
    }
}
