package com.neo4flix.movie_service.service;

import com.neo4flix.movie_service.DTOs.MovieRequest;
import com.neo4flix.movie_service.DTOs.MovieResponse;
import com.neo4flix.movie_service.DTOs.PageResponse;
import com.neo4flix.movie_service.repository.MovieQueryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MovieService {

    private final MovieQueryRepository queries;

    public PageResponse<MovieResponse> search(String title, String genre, Integer year, int page, int size) {
        title = blankToNull(title);
        genre = blankToNull(genre);
        return new PageResponse<>(
                queries.search(title, genre, year, page * size, size),
                page, size, queries.count(title, genre, year));
    }

    public MovieResponse get(String id) {
        return queries.findOne(id).orElseThrow(this::notFound);
    }

    public List<String> genres() { return queries.genres(); }

    public MovieResponse create(MovieRequest r) {
        String id = UUID.randomUUID().toString();
        queries.create(id, r);
        return get(id);
    }

    public MovieResponse update(String id, MovieRequest r) {
        if (!queries.exists(id)) throw notFound();
        queries.update(id, r);
        return get(id);
    }

    public void delete(String id) {
        if (!queries.exists(id)) throw notFound();
        queries.delete(id);
    }

    private static String blankToNull(String s) { return (s == null || s.isBlank()) ? null : s.trim(); }
    private ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Movie not found"); }
}
