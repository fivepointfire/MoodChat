<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Mood Chat - Graph Brainstorm

A graph-based AI brainstorming application with backend API for secure LLM integration and persistent storage.

## Architecture

- **Frontend**: React + TypeScript + Vite + ReactFlow
- **Backend**: Node.js + Express + SQLite + AI API Integration
- **Features**: 
  - Graph-based conversation visualization
  - Context-aware AI responses
  - Persistent graph storage
  - Secure API key management
  - Real-time streaming responses

## Run Locally

**Prerequisites:** Node.js (v18+)

### Backend Setup

1. Navigate to backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env` file:
   ```bash
   API_KEY=your_api_key_here
   PORT=3001
   DATABASE_PATH=./data/graphs.db
   NODE_ENV=development
   ```

4. Start backend server:
   ```bash
   npm run dev
   ```

### Frontend Setup

1. In a new terminal, navigate to project root:
   ```bash
   cd ..
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env.local` file:
   ```bash
   VITE_API_URL=http://localhost:3001
   ```

4. Start frontend:
   ```bash
   npm run dev
   ```

5. Open http://localhost:3000 in your browser

## Usage

- Click "Add Thought" to create new nodes
- Enter prompts and click "Generate" for AI responses
- Drag from node bottom to top of another to create connections
- Click "Save" to persist your graph
- Click "Load" to restore a saved graph
