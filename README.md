---
title: UptimeWatch
emoji: ⏱️
colorFrom: slate
colorTo: cyan
sdk: docker
pinned: false
tags:
- uptime-monitoring
- fastapi
- react
suggested_storage: small
---

UptimeWatch is a self-hosted uptime monitoring and credential vault app.

For Hugging Face Spaces, keep `sdk: docker` and use the `Dockerfile` in this repo. The container starts the FastAPI app on port `7860`, which is the port Spaces expects.
