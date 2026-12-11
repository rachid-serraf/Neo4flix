package com.neo4flix.movie_service.controller;

import com.neo4flix.movie_service.DTOs.MovieRequest;
import com.neo4flix.movie_service.DTOs.MovieResponse;
import com.neo4flix.movie_service.DTOs.PageResponse;
import com.neo4flix.movie_service.service.MovieService;
import jakarta.annotation.security.PermitAll;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/movies")
@RequiredArgsConstructor
@Validated
public class MovieController {

    private final MovieService service;

    @GetMapping
    @PermitAll
    public PageResponse<MovieResponse> search(
            @RequestParam(required = false) @Size(max = 100) String title,
            @RequestParam(required = false) @Size(max = 50) String genre,
            @RequestParam(required = false) @Min(1888) @Max(2100) Integer year,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.search(title, genre, year, page, size);
    }

    @GetMapping("/genres")
    @PermitAll
    public List<String> genres() { return service.genres(); }

    @GetMapping("/{id}")
    @PermitAll
    public MovieResponse get(@PathVariable String id) { return service.get(id); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public MovieResponse create(@Valid @RequestBody MovieRequest r) { return service.create(r); }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public MovieResponse update(@PathVariable String id, @Valid @RequestBody MovieRequest r) {
        return service.update(id, r);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void delete(@PathVariable String id) { service.delete(id); }
}