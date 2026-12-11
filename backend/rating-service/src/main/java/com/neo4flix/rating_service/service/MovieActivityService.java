package com.neo4flix.rating_service.service;

import com.neo4flix.rating_service.DTOs.RatingPage;
import com.neo4flix.rating_service.DTOs.RatingResponse;
import com.neo4flix.rating_service.DTOs.RatingSummary;
import com.neo4flix.rating_service.DTOs.WatchlistEntry;
import com.neo4flix.rating_service.repository.MovieActivityRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MovieActivityService {

    private static final BigDecimal HALF_STAR = new BigDecimal("0.5");
    private static final BigDecimal FIVE_STARS = BigDecimal.valueOf(5);
    private final MovieActivityRepository activity;

    public RatingResponse rate(String userId, String movieId, BigDecimal value) {
        return activity.upsertRating(userId, movieId, stars(value)).orElseThrow(() -> notFound("Movie"));
    }

    public RatingResponse updateRating(String userId, String movieId, BigDecimal value) {
        return activity.updateRating(userId, movieId, stars(value)).orElseThrow(() -> notFound("Rating"));
    }

    public void deleteRating(String userId, String movieId) {
        if (!activity.deleteRating(userId, movieId)) throw notFound("Rating");
    }

    public RatingResponse getRating(String userId, String movieId) {
        return activity.findRating(userId, movieId).orElseThrow(() -> notFound("Rating"));
    }

    @Transactional(readOnly = true)
    public RatingPage ratings(String userId, int page, int size) {
        return new RatingPage(activity.listRatings(userId, (long) page * size, size), page, size, activity.countRatings(userId));
    }

    public RatingSummary summary(String movieId) {
        return activity.summary(movieId).orElseThrow(() -> notFound("Movie"));
    }

    public WatchlistEntry addToWatchlist(String userId, String movieId) {
        return activity.addToWatchlist(userId, movieId).orElseThrow(() -> notFound("Movie"));
    }

    public void removeFromWatchlist(String userId, String movieId) {
        if (!activity.removeFromWatchlist(userId, movieId)) throw notFound("Watchlist entry");
    }

    public List<WatchlistEntry> watchlist(String userId) {
        return activity.watchlist(userId);
    }

    private static double stars(BigDecimal value) {
        if (value == null || value.compareTo(HALF_STAR) < 0 || value.compareTo(FIVE_STARS) > 0
                || value.remainder(HALF_STAR).signum() != 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rating must be 0.5 to 5 in half-star steps");
        }
        return value.doubleValue();
    }

    private static ResponseStatusException notFound(String resource) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, resource + " not found");
    }
}
