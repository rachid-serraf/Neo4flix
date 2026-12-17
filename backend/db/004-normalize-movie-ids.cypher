// Normalize existing MovieLens Movie ids to strings so seeded and newly created
// movies share the same id type. Run once against an already-seeded database:
//   docker exec -i neo4j-db cypher-shell -u "$NEO4J_USERNAME" -p "$NEO4J_PASSWORD" < backend/db/004-normalize-movie-ids.cypher
MATCH (m:Movie)
WHERE valueType(m.id) <> 'STRING'
SET m.id = toString(m.id);
