# AI Agent Setup Guide

This file is for AI coding agents (Claude Code, OpenClaw, OpenCode, Cline, Aider, etc.) to reference when a user asks to install and set up AIChatroom.

## What This Project Is

AIChatroom is a self-hosted web app where multiple AI models discuss a topic together. It requires Docker, PostgreSQL, and an OpenRouter API key. There is **no authentication** — it must run on a private network.

## Automated Installation (Docker Compose — Recommended)

Run these steps in order. Ask the user for their OpenRouter API key before starting.

### Step 1: Check Prerequisites

```bash
# Verify Docker and Docker Compose are installed
docker --version          # Need 20+
docker compose version    # Need v2+
```

If Docker is not installed, guide the user to https://docs.docker.com/get-docker/ — do not attempt to install Docker automatically as it varies by OS and requires elevated permissions.

### Step 2: Clone and Configure

```bash
git clone https://github.com/your-username/AIChatroom.git
cd AIChatroom

# Create .env from template
cp .env.example .env
```

Then edit the `.env` file and set these values:

```bash
OPENROUTER_API_KEY=<user's key>        # REQUIRED — get from https://openrouter.ai/keys
POSTGRES_PASSWORD=<generate a password> # REQUIRED — use a random string
BIND_ADDRESS=127.0.0.1                 # Change to Tailscale/Netbird IP if remote access needed
```

Generate a random password for Postgres:
```bash
openssl rand -hex 16
```

Also update the `DATABASE_URL` to use the same password:
```bash
DATABASE_URL=postgres://aichatroom:<same-password>@db:5432/aichatroom
```

### Step 3: Build and Start

```bash
# Build the sandbox image first (for code execution feature)
docker compose --profile build-only build sandbox

# Start all services
docker compose up -d

# Verify everything is running
docker compose ps
```

Expected services: `backend` (3001), `frontend` (8080), `db` (5432), `searxng` (8888).

### Step 4: Verify

```bash
# Check backend health
curl http://localhost:3001/api/health

# The frontend is at http://localhost:8080
```

If `BIND_ADDRESS` was set to a Tailscale/Netbird IP, replace `localhost` with that IP.

### Troubleshooting

```bash
# View logs if something fails
docker compose logs backend
docker compose logs db

# Common issues:
# - "FATAL: OPENROUTER_API_KEY environment variable is required" → .env key not set
# - Database connection refused → db container not healthy yet, wait 10s and retry
# - Port already in use → another service is on 3001/8080, change ports or stop it
```

## Local Development Setup (Without Docker for backend/frontend)

Use this when the user wants to modify code or can't use Docker for the app itself.

### Step 1: Prerequisites

- Node.js 20+ (`node --version`)
- PostgreSQL 16+ running locally
- OpenRouter API key

### Step 2: Database

```bash
# Create database (adjust credentials as needed)
psql -U postgres -c "CREATE USER aichatroom WITH PASSWORD 'changeme';"
psql -U postgres -c "CREATE DATABASE aichatroom OWNER aichatroom;"
```

### Step 3: Backend

```bash
cd backend
npm install

# Create .env
cat > .env << 'EOF'
HOST=0.0.0.0
PORT=3001
NODE_ENV=development
DATABASE_URL=postgres://aichatroom:changeme@localhost:5432/aichatroom
OPENROUTER_API_KEY=<user's key>
SEARXNG_URL=http://localhost:8888
DOCKER_HOST=unix:///var/run/docker.sock
SANDBOX_IMAGE=aichatroom-sandbox
SANDBOX_TIMEOUT_MS=10000
SANDBOX_MEMORY_MB=128
EOF

# Run migrations
npm run migrate

# Start dev server (auto-reloads)
npm run dev
```

### Step 4: Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:5173` (proxies API calls to backend on port 3001).

### Step 5 (Optional): SearXNG for web search

```bash
docker run -d -p 8888:8080 -v ./searxng:/etc/searxng searxng/searxng:latest
```

### Step 6 (Optional): Sandbox for code execution

```bash
docker build -t aichatroom-sandbox ./sandbox
```

## Project Structure

```
AIChatroom/
├── backend/                    # Node.js + Express + Socket.IO
│   └── src/
│       ├── index.ts            # Entry point
│       ├── config.ts           # Environment config
│       ├── orchestrator/       # Discussion engine (core logic)
│       │   ├── engine.ts       # Main round loop
│       │   ├── prompts.ts      # System prompts
│       │   ├── moderator.ts    # Final synthesis
│       │   ├── turn-allocator.ts
│       │   ├── convergence.ts
│       │   ├── summarizer.ts
│       │   └── tokens.ts
│       ├── llm/openrouter.ts   # LLM client (OpenRouter via OpenAI SDK)
│       ├── tools/              # Web search + code execution
│       ├── models/             # Database CRUD
│       ├── routes/             # REST API routes
│       ├── ws/handler.ts       # WebSocket handlers
│       └── db/migrations/      # SQL migrations
├── frontend/                   # React 19 + Vite + Tailwind
│   └── src/
│       ├── pages/              # TaskListPage, RoomPage
│       ├── components/         # ChatMessage, CreateTaskModal, etc.
│       ├── hooks/              # useRoom, useSocket, useTheme
│       ├── api/                # REST + WebSocket clients
│       └── i18n/               # Translations (en, zh, ja)
├── sandbox/                    # Dockerfile for code execution
├── searxng/                    # SearXNG config
├── docker-compose.yml
└── .env.example
```

## Key Technical Details

- **LLM Provider**: OpenRouter (supports 200+ models). Uses the OpenAI SDK with `baseURL: 'https://openrouter.ai/api/v1'`.
- **Database**: PostgreSQL. Migrations run automatically on backend start.
- **WebSocket**: Socket.IO for real-time streaming. Events: `message:stream`, `message:new`, `round:start`, `task:status`.
- **No auth**: The app has no authentication or authorization. It trusts all requests.

## Security Reminders for Users

When setting up for a user, always mention:

1. **No authentication** — anyone with network access can use the app and your API key
2. **Run on a private network only** — use Tailscale, Netbird, or a local network
3. **Never expose ports 3001/8080 to the public internet** without adding an auth proxy
4. **The OpenRouter API key is stored in plaintext** in the `.env` file
5. **Set a strong `POSTGRES_PASSWORD`** — don't use the default
