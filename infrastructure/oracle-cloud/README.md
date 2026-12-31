# OCI staging design

This is a proposed layout for an approved future deployment. No accounts, resources, DNS records or certificates have been created. Check tenancy limits, region capacity and actual cost before provisioning. A single small instance is a single failure domain and monitoring plus workers may require more memory than the available free allowance.

```mermaid
flowchart LR
 Browser --> TLS[Host reverse proxy with Let's Encrypt]
 TLS --> Web[Loopback Nginx and React]
 Web --> API
 API --> PrivateDB[PostgreSQL on persistent volume]
 API --> Redis
 API --> OCI[Private OCI object bucket]
 API --> Queue[RabbitMQ]
 Queue --> Workers
 Workers --> PrivateDB
 PrivateDB --> Backups[Encrypted off-host backups]
```

Use an isolated project and fresh volumes. Expose only TLS and the ACME challenge endpoint, restrict SSH to management addresses and keep data services private. Set the root environment from a secret store. The production overlay requires distinct credentials for PostgreSQL, RabbitMQ, SMTP, signing and the OCI S3 compatibility endpoint. Use URL-safe passwords for interpolated connection strings. Keep the region and namespace endpoint aligned. The bucket must already exist. The Compose override targets staging tests only. Use a separate project name, validate the merged Compose config and confirm there are no development accounts. Bootstrap a verified super administrator through a controlled database change with audit review.

Before a public rollout, set up the host TLS proxy to port 8080, test certificate renewal and preserve trusted client IPs across both proxies. Disable debug and private documentation paths. Use separate database migration and runtime roles. Verify backups and a rollback on a staging copy. Validate stock and payment reconciliation after deployment. Do not enable public checkout until the remaining release gates in docs/PROGRESS.md have passed.
