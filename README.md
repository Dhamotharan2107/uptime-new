---
title: UptimeWatch
emoji: ⏱️
colorFrom: gray
colorTo: green
sdk: docker
pinned: false
tags:
- uptime-monitoring
- fastapi
- react
suggested_storage: small
---

UptimeWatch is a self-hosted uptime monitoring and credential vault app.

✅ **Recent fix**: Increased `asyncpg` connection pool size (`max_size=20`, `min_size=2`, `max_inactive_connection_lifetime=300s`) to prevent `TooManyConnectionsError` crashes.

For Hugging Face Spaces, keep `sdk: docker` and use the `Dockerfile` in this repo. The container starts the FastAPI app on port `7860`, which is the port Spaces expects.
