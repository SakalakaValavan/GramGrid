# One GramGrid version (v1, v2 or v3) with its own server.
# Build from the top folder:  docker build -f docker/Dockerfile --build-arg VERSION=v3 -t gramgrid:v3 .
FROM python:3.13-alpine
ARG VERSION=v3
LABEL org.opencontainers.image.title="GramGrid" \
      org.opencontainers.image.source="https://github.com/SakalakaValavan/GramGrid" \
      org.opencontainers.image.description="Every Home, Its Own Sun: a simulated 1 kW solar microgrid for Sulur, Coimbatore"
COPY docker/serve.py /gramgrid/serve.py
COPY versions/${VERSION} /gramgrid/app
RUN adduser -D gramgrid && mkdir -p /gramgrid/app/data && chown gramgrid /gramgrid/app/data
USER gramgrid
ENV PYTHONUNBUFFERED=1 GRAMGRID_PORT=8000
EXPOSE 8000
CMD ["python", "/gramgrid/serve.py"]
