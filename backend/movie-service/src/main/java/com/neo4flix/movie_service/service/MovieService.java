package com.neo4flix.movie_service.service;

import com.neo4flix.movie_service.DTOs.MovieRequest;
import com.neo4flix.movie_service.DTOs.MovieResponse;
import com.neo4flix.movie_service.DTOs.PageResponse;
import com.neo4flix.movie_service.model.Genre;
import com.neo4flix.movie_service.model.Movie;
import com.neo4flix.movie_service.repository.MovieQueryRepository;
import com.neo4flix.movie_service.repository.MovieRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MovieService {

    private final MovieRepository movies;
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
        Movie m = new Movie();
        m.setTitle(r.title().trim());
        m.setReleaseYear(r.releaseYear());
        m.setGenres(toGenres(r.genres()));

        movies.save(m);
        return get(m.getId());
    }

    public MovieResponse update(String id, MovieRequest r) {
        if (!movies.existsById(id)) throw notFound();
        Movie m = new Movie();
        m.setTitle(r.title().trim());
        m.setReleaseYear(r.releaseYear());
        m.setGenres(toGenres(r.genres()));
        return get(id);
    }

    public void delete(String id) {
        if (!movies.existsById(id)) throw notFound();
        movies.deleteById(id);                             // SDN uses DETACH DELETE
    }

    private Set<Genre> toGenres(Set<String> names) {
        return names.stream().map(String::trim).map(Genre::new).collect(Collectors.toSet());
    }
    private static String blankToNull(String s) { return (s == null || s.isBlank()) ? null : s.trim(); }
    private ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Movie not found"); }
}