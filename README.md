# Mood Chat — Collaborative Graph-Based LLM Moodboard

A collaborative, graph‑driven, non‑linear conversational app. Nodes are prompts/responses; edges define contextual inheritance. It supports multi‑parent graphs, dynamic rewiring, vector search, real‑time collaboration, and streaming LLM responses.

![header image](./assets/header.png)

## What it does

- Collaborative Graph‑Based LLM Moodboard
  - Built a graph‑driven non‑linear conversational LLM where nodes represent prompts/responses and edges define contextual inheritance.
  - Implemented context propagation via ancestor traversal, supporting multi‑parent graphs and dynamic rewiring.
  - Developed backend services for graph storage, context assembly, and LLM integration with streaming responses.
  - Enabled real‑time collaboration with a shared moodboard, live presence, synchronized graph state, and conflict‑free multi‑user editing.

## Features

- **Non‑linear graph conversations**
  - Multi‑child & multi‑parent structures supported.
  - Drag between nodes to create edges; multiple parents allowed per node.
  - Reparent nodes at any time; edge weights supported for advanced flows.

- **Context propagation (two modes)**
  - Short‑term (direct parents): pulls the most recent ancestor prompts/responses up to `maxParents`.
  - Long‑term (vector search): uses embeddings to retrieve top‑K similar nodes from FAISS.
    - Default scoped to `ancestors_with_fallback` so ancestor hits are prioritized, then global fill if needed.

- **Vector embeddings & similarity**
  - Embeddings via Gemini `text-embedding-004` (768‑dim).
  - FAISS microservice (FastAPI) with endpoints: `/init`, `/upsert`, `/search`, `/remove`, `/clear`, `/stats`.
  - Backend wrapper ensures idempotent init, upsert on save/init, and cosine search.

- **Real‑time collaboration**
  - WebSocket collaboration server with room support and presence.
  - Conflict‑free editing of nodes/edges.

- **Streaming LLM responses**
  - Server‑Sent Events (SSE) stream responses for responsive UX.
  - Global system prompt provides concise, friendly tone with emojis and light Markdown.

- **Persistence & operations**
  - SQLite graph storage with list/load/save/delete.
  - Graph operations: reparent, remove, merge, split, update edge weights, find/break cycles, recompute embeddings.
  - Vector DB helpers: initialize, debug stats, text search.

- **In‑graph editing UX**
  - Node header shows edit and subtle delete (×) controls on hover.
  - Custom edges with a small, subtle (×) at the midpoint to delete an edge.
  - Dedicated Graph Ops panel for batch operations and diagnostics.

  ![dynamic edges](./assets/edges.gif)

## Architecture

- Frontend: React + TypeScript + Vite + React Flow
- Backend: Node.js + Express + SQLite + `@google/genai`
- Vector Service: FastAPI (`faiss-cpu`, `numpy`) at `http://localhost:6333`

## Setup (Windows PowerShell)

Prereqs: Node.js 18+, Python 3.10+, Google AI API key with access to `text-embedding-004`.

### 1) Install dependencies

```powershell
# Frontend (root)
cd D:\mood-chat
npm install

# Backend
cd D:\mood-chat\backend
npm install
```

### 2) Configure environment

Backend: create `backend/.env` with one of:
```
GEMINI_API_KEY=your_key
# or
API_KEY=your_key
```
Optional:
```
PORT=3001
DATABASE_PATH=./data/graphs.db
FAISS_URL=http://localhost:6333
```

Frontend: optionally set `env.local` at project root:
```
VITE_API_URL=http://localhost:3001
```

### 3) Start FAISS service

```powershell
cd D:\mood-chat\backend
.\start-faiss-service.bat
```
Confirm:
```powershell
irm http://localhost:6333/stats
# Expect: initialized False before /init
```
Initialize (optional):
```powershell
irm -Method POST -Uri http://localhost:6333/init -ContentType "application/json" -Body (@{ dimension = 768; metric = "cosine" } | ConvertTo-Json)
irm http://localhost:6333/stats
# Expect: initialized True, dimension 768
```

### 4) Start Backend

```powershell
cd D:\mood-chat\backend
$env:GEMINI_API_KEY="<your_key_here>"
npm run dev
```
If FAISS started after backend, restart backend.

### 5) Start Frontend

```powershell
cd D:\mood-chat
.\start-frontend.bat
```
Vite may pick another port if 3000 is busy.

## Quick Testing

Health:
```powershell
irm http://localhost:3001/api/health
```

Embedding:
```powershell
irm -Method POST -Uri http://localhost:3001/api/embedding -ContentType "application/json" -Body (@{
  text = "The quick brown fox"
  nodeId = "n0"
} | ConvertTo-Json)
```

Similarity flow:
```powershell
# Recompute embeddings on your graph
irm -Method POST -Uri http://localhost:3001/api/graph/recompute-embeddings -ContentType "application/json" -Body (@{ graphState = $graph } | ConvertTo-Json -Depth 6)

# Upsert vectors to FAISS
irm -Method POST -Uri http://localhost:3001/api/vector/initialize -ContentType "application/json" -Body (@{ graphState = $recomputed } | ConvertTo-Json -Depth 6)
irm http://localhost:6333/stats

# Similarity
irm -Method POST -Uri http://localhost:3001/api/similarity -ContentType "application/json" -Body (@{
  nodeId = "<queryNodeId>"
  topK = 5
  graphState = $recomputed
} | ConvertTo-Json -Depth 6)
```

## Using the App

- Add Thought → create node.
- Connect nodes → drag from bottom handle to top handle.
- Generate → stream model output.
- Graph Ops → reparent, merge, split, weights, cycles, recompute emb.
- Save/Load → persist/restore graphs.
- Delete in‑graph → hover × on node/edge to remove.

## Context Model

- Short‑term: direct parents (most recent first, limited by `maxParents`).
- Long‑term: vector search with `scope = ancestors_with_fallback` by default.

## Backend Endpoints (overview)

- Core: `POST /api/generate` (SSE), `POST /api/embedding`, `POST /api/similarity`
- Graph: `POST /api/graphs`, `GET /api/graphs/:id`, `GET /api/graphs`, `DELETE /api/graphs/:id`
  - Ops: `reparent`, `remove-node`, `merge-nodes`, `split-node`, `update-weights`, `recompute-embeddings`, `delete-edges`, `delete-nodes`
- Vector: `POST /api/vector/initialize`, `GET /api/vector/debug-stats`, `POST /api/vector/search`

## System Prompt Style

Concise, friendly answers with emojis and light Markdown.

## Troubleshooting

- FAISS not initialized → start service, init `/init` (768, cosine), restart backend if needed.
- Embedding errors → ensure `GEMINI_API_KEY` present; key must access `text-embedding-004`.
- Empty similarity → recompute embeddings; upsert via vector initialize; check `/stats` count.
- Port conflicts → change backend `PORT`; Vite auto‑selects a free port.

## License
![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)
This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.
