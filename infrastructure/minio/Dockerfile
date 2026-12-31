FROM golang:1.24 AS builder
RUN CGO_ENABLED=0 GOBIN=/bin go install github.com/minio/minio@RELEASE.2025-09-07T16-13-09Z
FROM debian:bookworm-slim
COPY --from=builder /bin/minio /usr/local/bin/minio
ENTRYPOINT ["minio"]
