# Node.js & TypeScript Microservice Starter

A lightweight, zero-runtime-dependency **TypeScript + Node.js** microservice template designed for fast startup, strict type safety, container-first deployments, and predictable observability.

## Features

- **Strict TypeScript (`ES2022` / `NodeNext`)** with zero third-party runtime dependencies
- **Kubernetes-ready probes:** `GET /healthz` and `GET /readyz`
- **Cache-aside abstraction (`CacheStore`):** Async TTL cache interface ready to swap between `MemoryCacheStore` (local/tests) and Redis
- **Sliding-window rate limiter** with `x-ratelimit-remaining` and `429 Too Many Requests`
- **Structured JSON logging** with per-request `x-request-id` correlation and latency tracking
- **Graceful shutdown** on `SIGINT` and `SIGTERM`
- **Multi-stage Docker build**, `docker-compose.yml` (PostgreSQL + Redis), and **GitHub Actions CI**

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm start
```

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe |
| `POST` | `/v1/items` | Create an item (`{"name": "..."}`) and populate cache |
| `GET` | `/v1/items/:id` | Fetch item (cache-aside) |
