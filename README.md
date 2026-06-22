# Cyber Threat Intelligence & Attack Surface Monitoring Portal
**Kerala Police Cyberdome**

A centralized, enterprise-grade web application for authorized cyber threat intelligence collection, asset inventory tracking, exposure monitoring, and AI-assisted reporting. Designed for security teams to monitor and manage their organizational attack surface with passive, non-intrusive monitoring.

**Status**: Active Development | **License**: Proprietary | **Version**: 1.1.0

---

## 📋 Table of Contents

- [Architecture](#architecture)
- [Core Capabilities & Features](#core-capabilities--features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [API Endpoints](#api-endpoints)
- [Configuration & API Keys](#configuration--api-keys)
- [Development Workflow](#development-workflow)
- [Security & Compliance](#security--compliance)

---

## Architecture

The platform follows a modern, decoupled microservices architecture designed for scalability and ease of integration:

| Component | Technology | Port | Purpose |
|-----------|-----------|------|---------|
| **Frontend** | Next.js 14 / React | 3000 | Stunning Glassmorphic SOC-style dashboard UI |
| **Backend API** | Node.js / Express | 5000 | Threat management, API integrations, and AI orchestration |
| **AI Service** | Python / FastAPI | 8000 | Advanced analytics and localized NLP processing |
| **Data Layer** | MongoDB, Redis, Elasticsearch | Various | Persistence, fast caching, and log searching |

---

## Core Capabilities & Features

✅ **Live Threat Intelligence Feed**
- Aggregates real-time threat data from CISA KEV (Known Exploited Vulnerabilities) and NVD (National Vulnerability Database).
- Dynamic threat feed sorting by severity and date.
- Auto-refreshing feed that pulls the latest vulnerabilities and exploits.

✅ **Interactive AI Threat Summarization**
- Deep integration with **Google Gemini Flash**.
- Clicking on any active CVE in the dashboard opens a detailed **Threat Analysis Modal**.
- The AI dynamically generates an Executive Summary and specific Mitigation Techniques tailored to the selected vulnerability.
- Robust error handling for high-demand spikes (503 Service Unavailable).

✅ **Dynamic API Key Management**
- Secure, on-the-fly configuration of external intelligence providers directly from the UI.
- Enter and validate API keys for **NVD**, **AlienVault OTX**, and **Google Gemini (AI Studio)**.
- Keys are dynamically saved to the backend `.env` file without requiring a server restart, triggering cache-clearing dynamically.

✅ **Automated PDF Report Generation**
- Built-in reporting capability utilizing `jspdf` and `html2canvas`.
- One-click snapshot of the entire dashboard, converting the glassmorphic UI into a shareable, high-resolution PDF for stakeholders and executive review.

✅ **Asset & Exposure Monitoring**
- Passive public findings aggregation (DNS records, WHOIS data).
- Tracking of critical infrastructure, exposed services, and phishing alerts.
- Certificate monitoring and expiry alerts.

✅ **Security & Access Control**
- JWT-based authentication layer.
- Role-based access control (RBAC) separating analysts from administrators.
- Strict input validation and REST API security middleware.

---

## Project Structure

```
Project Kerala Police/
├── frontend/                 # Next.js 14 Dashboard Application
│   ├── app/
│   │   ├── layout.js         # Root layout
│   │   ├── page.js           # Main dashboard UI (Live Feed, Modals)
│   │   ├── globals.css       # Global styling & Glassmorphism theme
│   │   └── utils/
│   │       └── reportGenerator.js # PDF Export Logic
│   ├── package.json
│   └── next.config.mjs
│
├── backend/                  # Express API Server
│   ├── server.js             # Core Express setup, routes, API endpoints
│   ├── services/
│   │   ├── threatApis.js     # NVD & CISA Integrations
│   │   └── aiSummarizer.js   # Google Gemini REST API Integration
│   ├── middleware/
│   │   └── security.js       # JWT Auth & Whitelisting
│   └── package.json
│
├── ai-service/               # Python Analytics Engine
│   ├── main.py               
│   └── requirements.txt
│
└── docker-compose.yml        # Orchestration
```

---

## Prerequisites

### System Requirements
- **OS**: Windows, macOS, or Linux
- **Docker & Docker Compose**: v20.10+
- **Node.js**: v18+ (for frontend/backend development)
- **Python**: v3.9+ (for AI service development)

---

## Quick Start

### 1. Clone and Setup
```bash
git clone <repository-url>
cd "Project Kerala Police"
```

### 2. Install Dependencies
**Backend:**
```bash
cd backend
npm install
```
**Frontend:**
```bash
cd ../frontend
npm install
```

### 3. Configure Environment
Set up your `.env` files in both the frontend and backend directories. Use the API settings modal in the UI to input your external keys later.

### 4. Start Development Servers
**Terminal 1 (Backend):**
```bash
cd backend
npm run dev
```

**Terminal 2 (Frontend):**
```bash
cd frontend
npm run dev
```

The application will be available at `http://localhost:3000`.

---

## API Endpoints

### Frontend API Integrations (Next.js connects to Backend)
- `GET /api/dashboard/summary` - Fetches global threat stats and metrics.
- `GET /api/threats/status` - Fetches the live list of critical CVEs and alerts.
- `POST /api/threats/summarize` - Sends a threat to the Gemini API to get an AI-generated analysis.
- `GET /api/settings/keys` - Retrieves the active status of configured API keys (masked).
- `POST /api/settings/keys` - Saves and validates new API keys provided from the UI.

### Internal Authentication
- `POST /api/auth/login` - JWT token acquisition
- `POST /api/auth/refresh` - Token refresh
- `POST /api/auth/logout` - Logout

---

## Configuration & API Keys

To unlock the full potential of the platform, configure the following keys via the **Settings (⚙️) Modal** in the UI:

1. **Google Gemini API Key**: Required for the real-time AI Summarization feature. Get one from [Google AI Studio](https://aistudio.google.com/app/apikey).
2. **NVD API Key**: Drastically increases the rate limit for fetching live vulnerabilities from NIST.
3. **AlienVault OTX**: Enriches the dashboard with specific threat campaigns and pulses.

---

## Development Workflow

- **Frontend Styling**: Built with pure Vanilla CSS (`globals.css`) emphasizing a modern, "WOW" factor via deep blues, glassmorphism (`backdrop-filter`), micro-animations, and responsive grids.
- **Backend Communication**: Standard REST patterns using `axios` and `fetch`. 
- **AI Integration**: Implemented via direct REST calls to the Google Generative Language API (`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent`) passing the key securely via the `X-goog-api-key` header to ensure maximum compatibility.

---

## Security & Compliance

### Design Principles
⚠️ **This platform is designed for authorized monitoring only.**

- ✅ **Passive reconnaissance**: Strictly relies on external API feeds and non-intrusive logging.
- ✅ **Secure Secrets Handling**: API keys are saved dynamically via the backend and never exposed to unauthorized frontend clients.
- ✅ **Whitelisted Middleware**: Sensitive endpoints are protected by JWT, while UI endpoints (`/api/settings/keys`, `/api/threats/summarize`) are securely whitelisted for operational ease.
- ❌ **No active scanning**: The platform does not engage in attack automation, scanning, or exploitation workflows.

**Last Updated**: June 2026
