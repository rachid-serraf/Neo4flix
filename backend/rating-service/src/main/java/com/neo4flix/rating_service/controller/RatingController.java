package com.neo4flix.rating_service.controller;

import com.neo4flix.rating_service.DTOs.RateMovieRequest;
import com.neo4flix.rating_service.DTOs.RatingPage;
import com.neo4flix.rating_service.DTOs.RatingResponse;
import com.neo4flix.rating_service.DTOs.RatingSummary;
import com.neo4flix.rating_service.DTOs.UpdateRatingRequest;
import com.neo4flix.rating_service.service.MovieActivityService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/ratings")
@RequiredArgsConstructor
public class RatingController {

    private final MovieActivityService activity;

    @PostMapping
    public RatingResponse rate(@AuthenticationPrincipal String userId, @Valid @RequestBody RateMovieRequest body) {
        return activity.rate(userId, body.movieId(), body.value());
    }

    @PutMapping("/{movieId}")
    public RatingResponse update(@AuthenticationPrincipal String userId, @PathVariable String movieId,
                                 @RequestBody UpdateRatingRequest body) {
        return activity.updateRating(userId, movieId, body.value());
    }

    @DeleteMapping("/{movieId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal String userId, @PathVariable String movieId) {
        activity.deleteRating(userId, movieId);
    }

    @GetMapping("/me")
    public RatingPage mine(@AuthenticationPrincipal String userId,
                           @RequestParam(defaultValue = "0") @Min(0) int page,
                           @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return activity.ratings(userId, page, size);
    }

    @GetMapping("/me/{movieId}")
    public RatingResponse mineForMovie(@AuthenticationPrincipal String userId, @PathVariable String movieId) {
        return activity.getRating(userId, movieId);
    }

    @GetMapping("/movie/{movieId}/summary")
    public RatingSummary summary(@PathVariable String movieId) {
        return activity.summary(movieId);
    }
}
