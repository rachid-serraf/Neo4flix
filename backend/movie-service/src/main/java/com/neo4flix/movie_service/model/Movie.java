package com.neo4flix.movie_service.model;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.neo4j.core.schema.GeneratedValue;
import org.springframework.data.neo4j.core.schema.Id;
import org.springframework.data.neo4j.core.schema.Node;
import org.springframework.data.neo4j.core.schema.Relationship;

import java.util.Set;

@Node("Movie")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Movie {
    @Id
    @GeneratedValue
    private String id;
    private String title;
    private Integer releaseYear;

    private String imdbId;
    private Long tmdbId;
    private String description;
    private String posterUrl;
    private String backdropUrl;
    private String releaseDate;
    private Integer runtime;
    private Double tmdbVoteAverage;
    private Integer tmdbVoteCount;
    private Long tmdbCollectionId;
    private String tmdbCollectionName;

    @Relationship(type = "IN_GENRE", direction = Relationship.Direction.OUTGOING)
    private Set<Genre> genres;
}