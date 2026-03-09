# AI Chatroom

A multi-AI-model collaborative discussion platform. Create a topic, pick AI models, and watch them debate, research, or brainstorm together in real-time — then get a synthesized answer.

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

![AI Chatroom Screenshot](screenshot.jpg)

## What It Does

1. **Create a task** — Define a topic and pick 2-10 AI models (via [OpenRouter](https://openrouter.ai))
2. **Watch them discuss** — Models take turns responding in rounds, with web search and code execution tools
3. **Get a synthesis** — A final model merges all perspectives into one coherent answer

### Features

- **Multi-model discussions** — Mix Claude, GPT, Gemini, Llama, Mistral, or any OpenRouter model
- **3 discussion modes** — Research, Debate, Brainstorm
- **Real-time streaming** — Watch AI responses stream token-by-token via WebSocket
- **Dynamic turn allocation** — AI decides who speaks next based on conversation context
- **Structured role enforcement** — Researchers cite evidence, Critics rebut, Creatives propose alternatives
- **Human-in-the-loop** — Inject messages mid-discussion to steer the conversation
- **Web search** — AI agents can search the web via SearXNG (self-hosted, private)
- **Code execution** — Sandboxed Docker containers for running code
- **Convergence detection** — Auto-detects when models agree, triggers early synthesis
- **Token tracking** — Live cost and token usage per model and per round
- **i18n** — English, Chinese, Japanese
- **Dark/Light theme**

## Security Warning

> **This application has NO authentication layer.** Anyone with network access can create tasks, use your API key, and execute code.
>
> **Do NOT expose this to the public internet.**
>
> Run it on a private network only:
> - **[Tailscale](https://tailscale.com)** — Zero-config mesh VPN (recommended)
> - **[Netbird](https://netbird.io)** — Open-source alternative
> - **Local network** — Behind a firewall with no port forwarding
>
> If you must expose it publicly, put it behind a reverse proxy with authentication (e.g., Authelia, Authentik, Cloudflare Access).

## Quick Start — Let an AI Agent Install It for You

The easiest way to set up AIChatroom is to let an AI coding agent do it. Just clone the repo, open it with your agent, and ask:

> Read AGENTS.md and help me install AIChatroom.

This works with:

| Agent | Command |
|-------|---------|
| [Claude Code](https://docs.anthropic.com/en/docs/claude-code) | `cd AIChatroom && claude` |
| [OpenCode](https://github.com/opencode-ai/opencode) | `cd AIChatroom && opencode` |
| [Cline](https://github.com/cline/cline) | Open folder in VS Code with Cline extension |
| [Aider](https://github.com/paul-gauthier/aider) | `cd AIChatroom && aider` |

The agent will read [`AGENTS.md`](AGENTS.md), check your prerequisites, configure environment variables, and start the services. All you need beforehand is:

- [Docker](https://docs.docker.com/get-docker/) installed
- An [OpenRouter API key](https://openrouter.ai/keys)

---

<details>
<summary><strong>Manual Setup (Docker Compose)</strong></summary>

```bash
# 1. Clone the repo
git clone https://github.com/your-username/AIChatroom.git
cd AIChatroom

# 2. Copy the example env and add your API key
cp .env.example .env
# Edit .env and set OPENROUTER_API_KEY=sk-or-v1-your-key-here
# Also set POSTGRES_PASSWORD to something secure

# 3. Build the sandbox image (needed for code execution)
docker compose --profile build-only build sandbox

# 4. Start everything
docker compose up -d

# 5. Open in your browser
# http://localhost:8080
```

To expose on a Tailscale/Netbird network, set `BIND_ADDRESS` in your `.env`:

```bash
BIND_ADDRESS=100.x.x.x   # Your Tailscale IP
```

### Stopping

```bash
docker compose down        # Stop services (keeps data)
docker compose down -v     # Stop and delete database
```

</details>

## Local Development (Without Docker)

### Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [PostgreSQL](https://www.postgresql.org/) 16+
- An [OpenRouter API key](https://openrouter.ai/keys)

### Backend

```bash
cd backend

# Install dependencies
npm install

# Set up environment
cp ../.env.example .env
# Edit .env:
#   OPENROUTER_API_KEY=sk-or-v1-your-key-here
#   DATABASE_URL=postgres://aichatroom:yourpassword@localhost:5432/aichatroom

# Create the database
createdb aichatroom  # or use psql

# Run database migrations
npm run migrate

# Start the dev server (auto-reloads on changes)
npm run dev
```

Backend runs on `http://localhost:3001`.

### Frontend

```bash
cd frontend

# Install dependencies
npm install

# Start Vite dev server (proxies API to backend)
npm run dev
```

Frontend runs on `http://localhost:5173`.

### Optional: SearXNG (web search)

```bash
docker run -d -p 8888:8080 \
  -v ./searxng:/etc/searxng \
  searxng/searxng:latest
```

### Optional: Sandbox (code execution)

```bash
cd sandbox
docker build -t aichatroom-sandbox .
```

## Configuration

All configuration is via environment variables. See [`.env.example`](.env.example) for the full list.

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENROUTER_API_KEY` | Yes | Your OpenRouter API key |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `POSTGRES_PASSWORD` | Yes (Docker) | Database password |
| `BIND_ADDRESS` | No | IP to bind services to (default: `127.0.0.1`) |
| `SEARXNG_URL` | No | SearXNG instance URL for web search |
| `SANDBOX_IMAGE` | No | Docker image for code execution |
| `CORS_ORIGIN` | No | Allowed CORS origin (default: `*`) |

## Architecture

```
┌─────────────┐     WebSocket      ┌──────────────┐
│   Frontend   │◄──────────────────►│   Backend    │
│  React+Vite  │     REST API      │  Express.js  │
└─────────────┘                    └──────┬───────┘
                                          │
                          ┌───────────────┼───────────────┐
                          │               │               │
                    ┌─────▼─────┐  ┌──────▼──────┐ ┌──────▼──────┐
                    │ PostgreSQL │  │  OpenRouter  │ │   SearXNG   │
                    │  Database  │  │   LLM API   │ │  Web Search │
                    └───────────┘  └─────────────┘ └─────────────┘
```

The orchestration engine (`backend/src/orchestrator/`) manages the discussion loop:

1. **Round start** — Allocates turns dynamically (via a cheap model)
2. **Agent turn** — Streams LLM response, handles tool calls (search, code exec)
3. **Between turns** — Drains human messages, checks convergence
4. **Round end** — Summarizes the round for context compression
5. **Synthesis** — Final model merges all perspectives

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Socket.IO
- **Backend**: Node.js, TypeScript, Express, Socket.IO
- **Database**: PostgreSQL 16
- **LLM**: OpenRouter (any model)
- **Search**: SearXNG (self-hosted)
- **Sandbox**: Docker containers

## License

[MIT](LICENSE)
