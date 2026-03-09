# CLAUDE.md — Instructions for Claude Code

## Project Overview

AIChatroom is a multi-AI-model collaborative discussion platform. Backend is Node.js/TypeScript/Express/Socket.IO, frontend is React 19/Vite/Tailwind. Database is PostgreSQL. LLM calls go through OpenRouter.

## Commands

```bash
# Backend
cd backend && npm run dev          # Start dev server (tsx watch)
cd backend && npm run migrate      # Run DB migrations
cd backend && npx tsc --noEmit     # Type check

# Frontend
cd frontend && npm run dev         # Start Vite dev server
cd frontend && npx tsc --noEmit    # Type check (use -b flag with tsconfig)

# Docker
docker compose up -d               # Start all services
docker compose down                # Stop all services
docker compose logs backend        # View backend logs
```

## Architecture

- `backend/src/orchestrator/engine.ts` — Core discussion loop. Manages rounds, turns, tool calls, human messages.
- `backend/src/llm/openrouter.ts` — LLM client. Uses OpenAI SDK with OpenRouter base URL.
- `backend/src/ws/handler.ts` — WebSocket event handlers. Human message queue lives here.
- `frontend/src/hooks/useRoom.ts` — Real-time room state via Socket.IO.
- `frontend/src/pages/RoomPage.tsx` — Main chat UI.

## Code Conventions

- Backend uses ES modules (`"type": "module"` in package.json). All imports use `.js` extension.
- Express route handlers use `asyncHandler()` wrapper from `utils/asyncHandler.ts`.
- Database queries use raw `pg` pool (named export `pool` from `db/connection.ts`), not an ORM.
- Frontend uses CSS variables for theming (`var(--bg-primary)`, etc.) with `data-theme` attribute.
- i18n uses a custom context system in `frontend/src/i18n/`. Hook: `useI18n()`.
- Message role is a TEXT column, not an enum. Valid values: `system`, `assistant`, `tool_call`, `tool_result`, `synthesis`, `human`.

## Important Notes

- No authentication layer exists. This is intentional — it's designed for private networks.
- The `pool` export from `db/connection.ts` is a named export, not default.
- Use `req.params.id as string` cast in Express route handlers.
- React hooks must be called before any conditional returns in components.
- When adding Socket.IO events, update both `backend/src/ws/handler.ts` and `frontend/src/hooks/useRoom.ts`.
