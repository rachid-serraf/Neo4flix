// Movies + genres
LOAD CSV WITH HEADERS FROM 'file:///movies.csv' AS row
CALL {
  WITH row
  WITH row, trim(row.title) AS t
  MERGE (m:Movie {id: toInteger(row.movieId)})
  SET m.title = CASE WHEN t =~ '.*\\(\\d{4}\\)$' THEN trim(left(t, size(t) - 7)) ELSE t END,
      m.releaseYear = CASE WHEN t =~ '.*\\(\\d{4}\\)$' THEN toInteger(left(right(t, 5), 4)) END
  WITH m, row
  UNWIND [g IN split(row.genres, '|') WHERE g <> '(no genres listed)'] AS gName
  MERGE (g:Genre {name: gName})
  MERGE (m)-[:IN_GENRE]->(g)
} IN TRANSACTIONS OF 1000 ROWS;

// Users + ratings
LOAD CSV WITH HEADERS FROM 'file:///ratings.csv' AS row
CALL {
  WITH row
  MERGE (u:User {id: 'ml-' + row.userId})
    ON CREATE SET u.username = 'ml_user_' + row.userId,
                  u.email = 'ml_user_' + row.userId + '@neo4flix.local',
                  u.role = 'USER'
  WITH u, row
  MATCH (m:Movie {id: toInteger(row.movieId)})
  MERGE (u)-[r:RATED]->(m)
  SET r.value = toFloat(row.rating),
      r.timestamp = datetime({epochSeconds: toInteger(row.timestamp)})
} IN TRANSACTIONS OF 5000 ROWS;