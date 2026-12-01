### Paradigm Shift: How Neo4j Compares to SQL, MongoDB, and Redis

Coming from SQL, MongoDB, and Redis, here is how Neo4j fits into your database knowledge base:

* **SQL Databases (e.g., PostgreSQL)** store data in **tables with strict schemas**. Complex relationships require joins or junction tables, which can become cumbersome and slow when traversing deep connections.
* **Document Databases (e.g., MongoDB)** store data in **schema-less JSON-like documents**. They excel at storing nested documents, but modeling interconnected relationships often requires embedding or manual application-level linking.
* **Key-Value Databases (e.g., Redis)** store data in **key-value pairs** optimized for ultra-fast lookup and caching.
* **Graph Databases (Neo4j)** are built specifically for applications with **dense, highly interconnected relationships** (such as social networks with accounts, tweets, and likes). Instead of computing joins at query time, Neo4j treats relationships as native, first-class entities stored alongside the data.

---

### Step 1: Core Building Blocks of Neo4j

Neo4j models data using a **property graph structure** made up of four main components:

1. **Nodes**: Represent entities or "things" (e.g., a person, an NBA player, a team, or a building).
2. **Labels**: Categorize nodes into specific domain types (e.g., `:Player`, `:Team`, `:Coach`). A single node can also have **multiple labels** simultaneously (e.g., `:Player:Coach:GeneralManager`).
3. **Properties**: Key-value pairs stored inside nodes to hold data attributes (e.g., `name: "LeBron James"`, `height: 2.06`, `weight: 120`).
4. **Relationships**: **Directional connections** linking two nodes together (e.g., a `(:Player)` has a `[:PLAYS_FOR]` relationship to a `(:Team)`). Relationships can also hold their own **properties** (e.g., `salary: 40000000` on a `PLAYS_FOR` edge).

---

### Step 2: Setup and Development Workflow

To set up a local workspace:
1. **Installation**: Download **Neo4j Desktop** from the Neo4j website, insert your activation key, and launch the application.
2. **Database Instance**: Create a new Project (e.g., named "NBA"), add a **Local Database Management System (DBMS)**, and set a master password.
3. **Execution Environment**: Open **Neo4j Browser** from the desktop interface to write and execute **Cypher** queries (Neo4j’s declarative query language, equivalent to SQL for graph data).

---

### Step 3: Mastering Cypher Step-by-Step

#### 1. Querying Nodes (`MATCH` and `RETURN`)
In Cypher, nodes are written inside parentheses `()`, while `MATCH` specifies patterns and `RETURN` outputs results:

* **Fetch all nodes in the database**:
  ```cypher
  MATCH (n)
  RETURN n;
  ```
* **Filter nodes by Label**:
  ```cypher
  MATCH (p:Player)
  RETURN p;
  ```
* **Extract specific properties & assign aliases**:
  ```cypher
  MATCH (p:Player)
  RETURN p.name AS name, p.height AS height;
  ```

#### 2. Filtering (`WHERE`, Logic, and Pagination)
* **Filter by specific properties**:
  ```cypher
  MATCH (p:Player)
  WHERE p.name = 'LeBron James'
  RETURN p;
  ```
  *(Alternatively, use inline property maps: `MATCH (p:Player {name: 'LeBron James'}) RETURN p;`)*
* **Logical conditions & arithmetic calculations** (`AND`, `OR`, `NOT`, `>`, `<`):
  ```cypher
  MATCH (p:Player)
  WHERE p.weight >= 100 AND p.height < 2.0
  RETURN p;
  ```
  ```cypher
  /* Filtering by calculated Body Mass Index (BMI > 25) */
  MATCH (p:Player)
  WHERE (p.weight / (p.height * p.height)) > 25
  RETURN p;
  ```
* **Sorting & Pagination** (`ORDER BY`, `SKIP`, `LIMIT`):
  ```cypher
  MATCH (p:Player)
  RETURN p
  ORDER BY p.height DESC
  SKIP 2
  LIMIT 2;
  ```

#### 3. Querying Relationships
Relationships are represented using arrows and square brackets: `(node1)-[:REL_TYPE]->(node2)`.

* **Find players playing for a specific team**:
  ```cypher
  MATCH (p:Player)-[r:PLAYS_FOR]->(t:Team)
  WHERE t.name = 'Los Angeles Lakers'
  RETURN p, t;
  ```
* **Filter by relationship properties** (e.g., contracts over \$35 million):
  ```cypher
  MATCH (p:Player)-[c:PLAYS_FOR]->(t:Team)
  WHERE c.salary >= 35000000
  RETURN p, c.salary;
  ```
* **Multi-hop traversal** (e.g., find LeBron's teammates earning over \$40 million):
  ```cypher
  MATCH (l:Player {name: 'LeBron James'})-[:TEAMMATE]-(tm:Player)
  MATCH (tm)-[c:PLAYS_FOR]->(t:Team)
  WHERE c.salary >= 40000000
  RETURN tm;
  ```

#### 4. Aggregations (`count`, `avg`, `sum`)
Cypher automatically groups by non-aggregated return fields:

* **Calculate average points per game per player**:
  ```cypher
  MATCH (p:Player)-[r:PLAYED_AGAINST]->(t:Team)
  RETURN p.name AS player, avg(r.points) AS ppg
  ORDER BY ppg DESC
  LIMIT 1;
  ```

#### 5. Creating Data (`CREATE`)
* **Create a standalone node with properties and multiple labels**:
  ```cypher
  CREATE (p:Player:GeneralManager {name: 'LeBron James', height: 2.01})
  RETURN p;
  ```
* **Create nodes and a connecting relationship in one step**:
  ```cypher
  CREATE (p:Player {name: 'Anthony Davis'})-[r:PLAYS_FOR {salary: 34000000}]->(t:Team {name: 'LA Lakers'});
  ```
* **Link existing nodes with a new relationship**:
  ```cypher
  MATCH (p:Player {name: 'LeBron James'}), (t:Team {name: 'LA Lakers'})
  CREATE (p)-[:PLAYS_FOR {salary: 40000000}]->(t);
  ```

#### 6. Updating Data (`SET` and `REMOVE`)
* **Add or update node properties / labels**:
  ```cypher
  MATCH (p:Player)
  WHERE id(p) = 0
  SET p.name = 'Anthony Davis', p.height = 2.08, p:Ref;
  ```
* **Update relationship properties**:
  ```cypher
  MATCH (p:Player {name: 'LeBron James'})-[c:PLAYS_FOR]->(t:Team)
  SET c.salary = 60000000;
  ```
* **Remove properties or labels**:
  ```cypher
  MATCH (p:Player {name: 'LeBron James'})
  REMOVE p.age, p:Ref;
  ```

#### 7. Deleting Data (`DELETE` and `DETACH DELETE`)
* **Delete a relationship only**:
  ```cypher
  MATCH (p:Player {name: 'Joel Embiid'})-[r:PLAYS_FOR]->(t:Team)
  DELETE r;
  ```
* **Delete a node with existing relationships** (requires `DETACH DELETE` to remove attached edges first):
  ```cypher
  MATCH (p:Player {name: 'Ja Morant'})
  DETACH DELETE p;
  ```
* **Wipe all nodes and relationships in the database**:
  ```cypher
  MATCH (n)
  DETACH DELETE n;
  ```
