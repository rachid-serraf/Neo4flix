FROM neo4j:5-community

USER root

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 curl unzip ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY fetch_tmdb.py bootstrap.sh /bootstrap/
RUN chmod +x /bootstrap/bootstrap.sh

ENTRYPOINT ["/bootstrap/bootstrap.sh"]
