# Base image: ubuntu:22.04
FROM ubuntu:22.04

# ARGs
# https://docs.docker.com/engine/reference/builder/#understand-how-arg-and-from-interact
ARG TARGETPLATFORM=linux/amd64,linux/arm64
ARG DEBIAN_FRONTEND=noninteractive

# neo4j 5.5.0 installation and some cleanup
RUN apt-get update && \
    apt-get install -y wget gnupg software-properties-common && \
    wget -O - https://debian.neo4j.com/neotechnology.gpg.key | apt-key add - && \
    echo 'deb https://debian.neo4j.com stable latest' > /etc/apt/sources.list.d/neo4j.list && \
    add-apt-repository universe && \
    apt-get update && \
	apt-get install -y nano unzip git neo4j python3-pip && \	
    apt-get autoremove -y && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*


ARG GITHUB_TOKEN
ARG NEO4J_AUTH
ARG GDS_VERSION=2.16.0

ENV NEO4J_AUTH=${NEO4J_AUTH}

RUN pip install --upgrade pip && \
    pip install pandas pyarrow neo4j

RUN mkdir -p /app

RUN wget https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_2022-03.parquet -P /app/

RUN cp /app/yellow_tripdata_2022-03.parquet /yellow_tripdata_2022-03.parquet

RUN git clone https://${GITHUB_TOKEN}@github.com/SPRING-2025-CSE-511-37761/amakulur_Repositories.git /Phase_1

RUN mkdir -p /cse511 && \
    cp /Phase_1/Project_Phase_1/data_loader.py /cse511/ && \
    cp /cse511/data_loader.py /data_loader.py


RUN wget https://graphdatascience.ninja/neo4j-graph-data-science-${GDS_VERSION}.zip -O /tmp/neo4j-graph-data-science-${GDS_VERSION}.zip && \
    unzip /tmp/neo4j-graph-data-science-${GDS_VERSION}.zip -d /tmp/ && \
    mv /tmp/neo4j-graph-data-science-${GDS_VERSION}.jar /var/lib/neo4j/plugins/ && \
    rm -rf /tmp/neo4j-graph-data-science-${GDS_VERSION}.zip /tmp/neo4j-graph-data-science-${GDS_VERSION}


RUN echo "dbms.security.procedures.unrestricted=gds.*" >> /etc/neo4j/neo4j.conf && \
	echo "dbms.security.procedures.allowlist=gds.*" >> /etc/neo4j/neo4j.conf && \
	echo "dbms.security.auth_enabled=true" >> /etc/neo4j/neo4j.conf && \
    echo "dbms.default_listen_address=0.0.0.0" >> /etc/neo4j/neo4j.conf && \
    echo "dbms.default_advertised_address=localhost" >> /etc/neo4j/neo4j.conf

RUN if [ -z "$NEO4J_AUTH" ]; then echo "NEO4J_AUTH build arg is required"; exit 1; fi && \
    neo4j-admin dbms set-initial-password "${NEO4J_AUTH#neo4j/}"

# Run the data loader script
RUN chmod +x /cse511/data_loader.py && \
    neo4j start && \
    python3 data_loader.py && \
    neo4j stop

# Expose neo4j ports
EXPOSE 7474 7687

# Start neo4j service and show the logs on container run
CMD ["/bin/bash", "-c", "neo4j start && tail -f /dev/null"]
