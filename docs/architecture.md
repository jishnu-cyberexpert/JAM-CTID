# Platform architecture

## Services

- `frontend`: Next.js dashboard for analysts and SOC teams.
- `backend`: Express API for dashboard, assets, threats, and authentication endpoints.
- `ai-service`: FastAPI service for AI summarization and risk scoring.
- `mongo`: Primary data store for assets, incidents, and report metadata.
- `redis`: Cache and short-lived session/queue support.
- `elasticsearch`: Search and correlation over threat and exposure findings.

## Deployment model

The Docker Compose configuration is suitable for local development and CI validation. The service boundaries are designed to support Kubernetes deployment by separating the frontend, API, analytics, and data tiers.

## Security posture

- Only authorized asset domains are intended for monitoring.
- Passive data collection and correlation are emphasized.
- No attack automation or exploitation execution is included.
