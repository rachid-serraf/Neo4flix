# Neo4j Cypher Cheat Sheet (For SQL Developers)

Welcome to **Cypher**, Neo4j’s declarative graph query language. If you already know SQL, you already understand 70% of Cypher's concepts—you just need to shift your mental model from **tables & joins** to **nodes & relationships**.

---

## 1. The Mental Model Shift

| SQL Concept | Neo4j / Cypher Concept | Visual Syntax |
| :--- | :--- | :--- |
| Table | **Label** | `:Person`, `:Product` |
| Row / Record | **Node** | `(p:Person)` |
| Column / Field | **Property** | `{name: 'Alice', age: 30}` |
| Foreign Key / Join Table | **Relationship** | `-[:KNOWS]->` or `<-[:BOUGHT]-` |
| `SELECT ... FROM` | `MATCH ... RETURN` | `MATCH (n) RETURN n` |

### Core Syntax Rules
* **Nodes** are wrapped in parentheses: `(n)`
* **Relationships** are wrapped in square brackets with arrows showing direction: `-[r]->` or `<-[r]-` or `-[r]-` (undirected)
* **Labels & Relationship Types** start with a colon: `:User`, `:FOLLOWS`
* **Properties** are key-value pairs inside curly braces: `{id: 1, active: true}`
* **Variables** (aliases) go *before* the colon: `(u:User)` means "a node with label `User` aliased as `u`".

---

## 2. Reading Data (`SELECT` $\rightarrow$ `MATCH`)

### Basic Select & Filter
**SQL:**
```sql
SELECT u.name, u.email 
FROM users u 
WHERE u.age > 25 AND u.country = 'Morocco';
```
**Cypher:**
```cypher
MATCH (u:User)
WHERE u.age > 25 AND u.country = 'Morocco'
RETURN u.name, u.email;
```
*(Note: You can also filter inline for exact matches: `MATCH (u:User {country: 'Morocco'})`)*

### Joins (`JOIN` $\rightarrow$ Pattern Matching)
In Cypher, you "draw" the join using ASCII art.

**SQL (Inner Join):**
```sql
SELECT u.name, p.title
FROM users u
JOIN orders o ON u.id = o.user_id
JOIN products p ON o.product_id = p.id;
```
**Cypher:**
```cypher
MATCH (u:User)-[:PLACED]->(o:Order)-[:CONTAINS]->(p:Product)
RETURN u.name, p.title;
```
*(Notice: If you don't need variables for `o` or the relationships, you can omit them: `(u:User)-[:PLACED]->(:Order)-[:CONTAINS]->(p:Product)`)*

### Left Outer Join (`LEFT JOIN` $\rightarrow$ `OPTIONAL MATCH`)
**SQL:**
```sql
SELECT u.name, o.id
FROM users u
LEFT JOIN orders o ON u.id = o.user_id;
```
**Cypher:**
```cypher
MATCH (u:User)
OPTIONAL MATCH (u)-[:PLACED]->(o:Order)
RETURN u.name, o.id;
```
*(If a user has no orders, `o.id` will return `null`.)*

### Sorting, Pagination & Distinct
**SQL:**
```sql
SELECT DISTINCT city FROM users ORDER BY city DESC LIMIT 10 OFFSET 20;
```
**Cypher:**
```cypher
MATCH (u:User)
RETURN DISTINCT u.city
ORDER BY u.city DESC
SKIP 20
LIMIT 10;
```

---

## 3. Aggregations & Grouping (`GROUP BY`)

**Crucial Difference:** Cypher has **no `GROUP BY` keyword**. Any non-aggregated column in your `RETURN` (or `WITH`) clause automatically becomes the grouping key!

**SQL:**
```sql
SELECT country, COUNT(*) AS user_count, AVG(age) AS avg_age
FROM users
GROUP BY country
HAVING COUNT(*) > 5;
```
**Cypher:**
```cypher
MATCH (u:User)
WITH u.country AS country, COUNT(u) AS user_count, AVG(u.age) AS avg_age
WHERE user_count > 5
RETURN country, user_count, avg_age;
```
*(Note: `WITH` acts like a SQL CTE or subquery, piping results from one part of the query to the next so you can filter aggregated values like `HAVING`.)*

---

## 4. Writing & Modifying Data (`INSERT`, `UPDATE`, `DELETE`)

### Create Nodes (`INSERT`)
**SQL:**
```sql
INSERT INTO users (name, age) VALUES ('Sara', 28);
```
**Cypher:**
```cypher
CREATE (u:User {name: 'Sara', age: 28})
RETURN u;
```

### Create Relationships (Connecting Existing Nodes)
**Cypher:**
```cypher
MATCH (a:User {name: 'Sara'}), (b:User {name: 'Youssef'})
CREATE (a)-[:FOLLOWS {since: 2024}]->(b);
```

### Upsert (`INSERT ... ON CONFLICT` $\rightarrow$ `MERGE`)
`MERGE` checks if a pattern exists; if it does, it matches it. If not, it creates it.
```cypher
MERGE (u:User {email: 'sara@example.com'})
ON CREATE SET u.created_at = timestamp(), u.name = 'Sara'
ON MATCH SET u.last_login = timestamp()
RETURN u;
```
⚠️ **Best Practice:** Always `MERGE` on a unique identifier first, then `SET` other properties, otherwise `MERGE` will create a duplicate node if even one property differs!

### Update Properties (`UPDATE`)
**SQL:**
```sql
UPDATE users SET age = 29, status = 'active' WHERE name = 'Sara';
```
**Cypher:**
```cypher
MATCH (u:User {name: 'Sara'})
SET u.age = 29, u.status = 'active';
```
* **Add a Label:** `SET u:PremiumUser`
* **Remove a Property:** `REMOVE u.status` (or `SET u.status = null`)
* **Remove a Label:** `REMOVE u:PremiumUser`

### Delete Data (`DELETE` & `DETACH DELETE`)
In Neo4j, you **cannot** delete a node that still has relationships attached to it (similar to foreign key constraints).

**Delete a relationship only:**
```cypher
MATCH (a:User {name: 'Sara'})-[r:FOLLOWS]->(b:User {name: 'Youssef'})
DELETE r;
```

**Delete a node AND all its relationships (Cascade Delete):**
```cypher
MATCH (u:User {name: 'Sara'})
DETACH DELETE u;
```

---

## 5. Subqueries & Query Chaining (`WITH`)

Think of `WITH` as chaining queries together in a pipeline. Variables not included in `WITH` are dropped from scope.

```cypher
// Find top 3 customers by spend, then find what categories they buy
MATCH (u:User)-[:PLACED]->(o:Order)
WITH u, SUM(o.total) AS total_spent
ORDER BY total_spent DESC
LIMIT 3
MATCH (u)-[:PLACED]->(:Order)-[:CONTAINS]->(p:Product)
RETURN u.name, total_spent, COLLECT(DISTINCT p.category) AS categories;
```
*(Bonus: `COLLECT()` aggregates rows into a list/array, similar to `ARRAY_AGG()` in PostgreSQL.)*

---

## 6. Graph Superpowers (Things Hard in SQL)

This is why you use Neo4j instead of recursive CTEs in SQL.

### Variable-Length Paths (Hops)
Find friends of friends (2 hops away):
```cypher
MATCH (u:User {name: 'Sara'})-[:FOLLOWS*2]->(fof:User)
RETURN DISTINCT fof.name;
```

Find connections between 1 and 4 hops away:
```cypher
MATCH (u:User {name: 'Sara'})-[:FOLLOWS*1..4]->(connection:User)
RETURN DISTINCT connection.name;
```

### Shortest Path
Find the shortest connection path between two people:
```cypher
MATCH path = shortestPath(
  (a:User {name: 'Sara'})-[:FOLLOWS*]-(b:User {name: 'Omar'})
)
RETURN path, length(path) AS degrees_of_separation;
```

### Checking Existence (`EXISTS`)
Find users who have placed at least one order, without duplicating rows:
```cypher
MATCH (u:User)
WHERE EXISTS { (u)-[:PLACED]->(:Order) }
RETURN u.name;
```

---

## 7. Schema, Indexes & Constraints (`DDL`)

Neo4j is schema-optional, but you should always add constraints and indexes for data integrity and fast lookups (entry points into the graph).

### Unique Constraint (Also automatically creates an Index!)
```cypher
CREATE CONSTRAINT user_email_unique IF NOT EXISTS
FOR (u:User) REQUIRE u.email IS UNIQUE;
```

### Standard Index (For faster `WHERE` lookups)
```cypher
CREATE INDEX user_name_idx IF NOT EXISTS
FOR (u:User) ON (u.name);
```

### View Constraints & Indexes
```cypher
SHOW CONSTRAINTS;
SHOW INDEXES;
```

---

## 8. Useful Operators & Functions Reference

| Category | Cypher Syntax | SQL Equivalent |
| :--- | :--- | :--- |
| **Null Check** | `WHERE u.age IS NOT NULL` | `WHERE age IS NOT NULL` |
| **String Match** | `STARTS WITH`, `ENDS WITH`, `CONTAINS` | `LIKE 'abc%'`, `'%abc'`, `'%abc%'` |
| **Regex** | `WHERE u.email =~ '.*@gmail\\.com'` | `REGEXP` / `~` |
| **List Check** | `WHERE u.city IN ['Rabat', 'Casablanca']` | `WHERE city IN ('Rabat', 'Casablanca')` |
| **Conditionals** | `CASE WHEN x > 0 THEN 'Pos' ELSE 'Neg' END` | `CASE WHEN ... END` |
| **Coalesce** | `coalesce(u.nickname, u.name)` | `COALESCE(nickname, name)` |
| **List Aggregation** | `collect(p.name)` | `ARRAY_AGG(name)` |
| **Unnest List** | `UNWIND ['a', 'b'] AS item` | `UNNEST(ARRAY['a', 'b'])` |
| **Query Plan** | `EXPLAIN MATCH ...` / `PROFILE MATCH ...` | `EXPLAIN` / `EXPLAIN ANALYZE` |