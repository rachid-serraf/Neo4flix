package com.neo4flix.rating_service.controller;

import com.neo4flix.rating_service.DTOs.WatchlistEntry;
import com.neo4flix.rating_service.service.MovieActivityService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/watchlist")
@RequiredArgsConstructor
public class WatchlistController {

    private final MovieActivityService activity;

    @PostMapping("/{movieId}")
    public WatchlistEntry add(@AuthenticationPrincipal String userId, @PathVariable String movieId) {
        return activity.addToWatchlist(userId, movieId);
    }

    @DeleteMapping("/{movieId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal String userId, @PathVariable String movieId) {
        activity.removeFromWatchlist(userId, movieId);
    }

    @GetMapping
    public List<WatchlistEntry> list(@AuthenticationPrincipal String userId) {
        return activity.watchlist(userId);
    }
}
