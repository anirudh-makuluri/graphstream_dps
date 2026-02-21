from neo4j import GraphDatabase

class Interface:
    def __init__(self, uri, user, password):
        self._driver = GraphDatabase.driver(uri, auth=(user, password), encrypted=False)
        self._driver.verify_connectivity()

    def close(self):
        self._driver.close()

    def pagerank(self, max_iterations, weight_property):
        with self._driver.session() as session:
            session.run("CALL gds.graph.drop('tripGraph', false) YIELD graphName")

            session.run(f"""
                CALL gds.graph.project(
                    'tripGraph',
                    'Location',
                    {{
                        TRIP: {{
                            properties: '{weight_property}'
                        }}
                    }}
                )
            """)

            result = session.run(f"""
                CALL gds.pageRank.stream('tripGraph', {{
                    maxIterations: $max_iterations,
                    relationshipWeightProperty: $weight_property
                }})
                YIELD nodeId, score
                RETURN gds.util.asNode(nodeId).name AS name, score
                ORDER BY score DESC
            """, max_iterations=max_iterations, weight_property=weight_property)

            records = result.data()

            return [records[0], records[-1]]

    def bfs(self, start_node, last_node):
        with self._driver.session() as session:
            session.run("CALL gds.graph.drop('tripGraph', false) YIELD graphName")

            session.run("""
            CALL gds.graph.project(
                'tripGraph',
                'Location',
                'TRIP'
            )
        """)

            result = session.run("""
            MATCH (start:Location {name: $start}), (end:Location {name: $end})
            CALL gds.bfs.stream('tripGraph', {
                sourceNode: start,
                targetNodes: [end]
            })
            YIELD path
            RETURN [node in nodes(path) | node.name] AS path
        """, start=start_node, end=last_node)

            paths = result.data()
            return [{"path": [{"name": name} for name in path["path"]]} for path in paths]
