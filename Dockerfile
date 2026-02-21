# Optional local Neo4j image. Credentials are supplied only when the container starts.
FROM neo4j:5.26-community

# Enable GDS at runtime with NEO4J_PLUGINS='["graph-data-science"]'.
# Run data_loader.py from the host after Neo4j is healthy; no secret or dataset is baked in.
EXPOSE 7474 7687
