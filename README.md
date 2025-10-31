# Mood Chat – Graph Brainstorm

An interactive graph-based brainstorming app with AI assistance, vector search, and collaboration. Build idea graphs as nodes and edges, generate concise friendly AI replies with emoji + lightweight Markdown, and retrieve long-term context using FAISS-backed similarity search.

## ✨ Features

- Graph canvas for prompts/responses as nodes; edges represent conversation/context links
- AI responses (Gemini) with global system style: short, friendly, emoji + lightweight Markdown
- Context propagation:
  - Short-term: uses recent parent subgraph prompts/responses
  - Long-term: vector similarity via FAISS; prefers ancestors first (configurable scope)
- Vector embeddings with `text-embedding-004` and a Python FAISS microservice
- Collaboration via WebSocket (y-websocket)
- Graph operations: reparent, merge, split, update edge weights, recompute embeddings, cycle detection/fix
- Delete nodes/edges from the Graph Ops panel and directly in-canvas via subtle “×” affordances

## 🧱 Architecture

- **Frontend**: React + TypeScript + Vite + React Flow
- **Backend**: Node.js + Express + TypeScript + SQLite
- **Vector Service**: Python + FastAPI + `faiss-cpu`

## 🧰 Requirements

- Node.js 18+
- Python 3.10+
- Windows PowerShell (commands below use PowerShell)
- Google AI Studio key with access to `text-embedding-004`

## 🔑 Environment

Create `.env` in `backend/` with one of:

```
GEMINI_API_KEY=your_key_here
# or
API_KEY=your_key_here

# Optional overrides
# PORT=3001
# DATABASE_PATH=./data/graphs.db
# FAISS_URL=http://localhost:6333
```

Samples: `backend/env.example`, `env.local.example`.

## 🚀 Setup

One-time install:

```powershell
# Frontend
cd D:\mood-chat
npm install

# Backend
cd D:\mood-chat\backend
npm install
```

## ▶️ Start Services (order matters)

1) FAISS service

```powershell
cd D:\mood-chat\backend
.\start-faiss-service.bat
```

Health:

```powershell
irm http://localhost:6333/stats
```

2) Backend

```powershell
cd D:\mood-chat\backend
$env:GEMINI_API_KEY="<your_key>"
npm run dev
```

Health:

```powershell
irm http://localhost:3001/api/health
```

3) Frontend

```powershell
cd D:\mood-chat
.\start-frontend.bat
```

Open the printed URL (Vite will pick another port if 3000 is busy).

## 🧪 Quick Tests

Generate an embedding:

```powershell
irm -Method POST -Uri http://localhost:3001/api/embedding -ContentType "application/json" -Body (@{
  text = "Hello world"
  nodeId = "n0"
} | ConvertTo-Json)
```

Load vectors from a graph (explicit init via backend):

```powershell
$init = irm -Method POST -Uri http://localhost:3001/api/vector/initialize -ContentType "application/json" -Body (@{ graphState = $graph } | ConvertTo-Json -Depth 8)
irm http://localhost:6333/stats
```

Similarity search (backend):

```powershell
irm -Method POST -Uri http://localhost:3001/api/similarity -ContentType "application/json" -Body (@{
  nodeId = "a"; topK = 3; graphState = $graph
} | ConvertTo-Json -Depth 8) | ConvertTo-Json -Depth 8
```

Ad‑hoc text query (backend → embed + FAISS):

```powershell
irm -Method POST -Uri http://localhost:3001/api/vector/search -ContentType "application/json" -Body (@{
  text = "Pet animals that people keep at home"
  topK = 3
} | ConvertTo-Json) | ConvertTo-Json -Depth 6
```

## 🧠 Context Strategy

- Short-term (default): direct parents (by timestamp) up to `maxParents`, converted into turns.
- Long-term (vector): current node embedding → FAISS top‑K similar nodes → turns.
  - Scope (default `ancestors_with_fallback`): `ancestors` | `ancestors_with_fallback` | `global`.

## 🧩 UI Tips

- Add Thought to create a node; connect nodes from bottom handle → top handle
- Hover node: edit (✎) and subtle delete (×) controls
- Hover edge: subtle (×) to delete edge
- Graph Ops: reparent, remove, merge, split, recompute embeddings, find/break cycles, batch delete by IDs

## 📡 Backend API (selected)

- GET `/api/health`
- POST `/api/generate` (SSE) – `{ nodeId, prompt, graphState, contextMode, maxParents, topK, scope }`
- POST `/api/embedding`
- POST `/api/similarity`
- Graph: `POST /api/graphs`, `GET /api/graphs/:id`, `GET /api/graphs`, `DELETE /api/graphs/:id`
- Ops: `POST /api/graph/reparent`, `.../remove-node`, `.../merge-nodes`, `.../split-node`, `.../update-weights`, `.../recompute-embeddings`
- Deletions: `POST /api/graph/delete-edges` `{ graphState, edgeIds }`, `POST /api/graph/delete-nodes` `{ graphState, nodeIds }`
- Vector helpers: `POST /api/vector/initialize`, `GET /api/vector/debug-stats`, `POST /api/vector/search`

FAISS microservice: `/init`, `/upsert`, `/search`, `/remove`, `/clear`, `/stats`

## 🧯 Troubleshooting

- FAISS not initialized: start service, call `/init`, or use `/api/vector/initialize`; restart backend if FAISS started later
- Embedding error: ensure `.env` has `GEMINI_API_KEY`/`API_KEY`; restart backend; key must allow `text-embedding-004`
- Empty similarity: recompute + save/init to upsert embeddings; FAISS stats should show `count > 0`
- Edge X not clickable: refresh – we enable pointer events on the label container

## 📜 Scripts

- Frontend: `start-frontend.bat`
- Backend: `npm run dev` (in `backend/`)
- FAISS: `backend/start-faiss-service.bat` (venv + ensurepip + `python -m pip` + uvicorn)
