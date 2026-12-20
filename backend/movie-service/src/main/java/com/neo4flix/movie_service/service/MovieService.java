package com.neo4flix.movie_service.service;

import com.neo4flix.movie_service.DTOs.MovieRequest;
import com.neo4flix.movie_service.DTOs.MovieResponse;
import com.neo4flix.movie_service.DTOs.PageResponse;
import com.neo4flix.movie_service.repository.MovieQueryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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
        validateRelations(null, r);
        String id = UUID.randomUUID().toString();
        queries.create(id, r);
        return get(id);
    }

    public MovieResponse update(String id, MovieRequest r) {
        if (!queries.exists(id)) throw notFound();
        validateRelations(id, r);
        queries.update(id, r);
        return get(id);
    }

    public void delete(String id) {
        if (!queries.exists(id)) throw notFound();
        queries.delete(id);
    }

    private void validateRelations(String movieId, MovieRequest r) {
        Set<String> sequelOf = relatedIds(r.sequelOfIds());
        Set<String> prequelOf = relatedIds(r.prequelOfIds());
        Set<String> sameFranchise = relatedIds(r.sameFranchiseIds());
        if (movieId != null && (sequelOf.contains(movieId) || prequelOf.contains(movieId)
                || sameFranchise.contains(movieId))) {
            throw badRequest("A movie cannot be related to itself");
        }
        Set<String> overlap = new HashSet<>(sequelOf);
        overlap.retainAll(prequelOf);
        if (!overlap.isEmpty()) {
            throw badRequest("A movie cannot be both sequel and prequel of the same movie");
        }
        Set<String> ids = new HashSet<>(sequelOf);
        ids.addAll(prequelOf);
        ids.addAll(sameFranchise);
        if (!ids.isEmpty()) {
            List<String> missing = queries.missingIds(ids);
            if (!missing.isEmpty()) {
                throw badRequest("Unknown related movie(s): " + String.join(", ", missing));
            }
        }
    }

    private static Set<String> relatedIds(Set<String> ids) {
        if (ids == null) return Set.of();
        return ids.stream().map(String::trim).filter(id -> !id.isEmpty()).collect(Collectors.toSet());
    }

    private static String blankToNull(String s) { return (s == null || s.isBlank()) ? null : s.trim(); }
    private ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Movie not found"); }
    private ResponseStatusException badRequest(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
}
