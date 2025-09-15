# Setup Guide

## Prerequisites

- Node.js v18 or higher
- npm or yarn
- AI API key (Google AI / Gemini - [Get one here](https://aistudio.google.com/app/apikey))

## Quick Start

### 1. Backend Setup

```bash
cd backend
```

Create a `.env` file in the `backend` directory:

```env
API_KEY=your_actual_api_key_here
PORT=3001
DATABASE_PATH=./data/graphs.db
NODE_ENV=development
```

Install dependencies (if not already done):

```bash
npm install
```

Start the backend server:

```bash
npm run dev
```

You should see:
```
✅ Database initialized
✅ AI service initialized
🚀 Server running on http://localhost:3001
📊 Database: ./data/graphs.db
```

### 2. Frontend Setup

Open a **new terminal window** and navigate to the project root:

```bash
cd d:\mood-chat
```

Create a `.env.local` file in the root directory:

```env
VITE_API_URL=http://localhost:3001
```

Install dependencies (if not already done):

```bash
npm install
```

Start the frontend:

```bash
npm run dev
```

You should see:
```
  VITE v6.x.x  ready in xxx ms

  ➜  Local:   http://localhost:3000/
  ➜  Network: http://192.168.x.x:3000/
```

### 3. Open the Application

Open your browser and navigate to: http://localhost:3000

## Using the Application

1. **Create Nodes**: Click "Add Thought" to create a new brainstorming node
2. **Generate AI Responses**: Type a prompt and click "Generate"
3. **Connect Nodes**: Drag from the bottom handle of one node to the top handle of another
4. **Save Your Work**: Click "Save" to persist your graph to the database
5. **Load Previous Work**: Click "Load" and enter a graph ID

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│  - Graph visualization (ReactFlow)                           │
│  - Real-time UI updates                                      │
│  - User interactions                                         │
│  Port: 3000                                                  │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ HTTP/SSE
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                    Backend API (Express)                     │
│  - Context assembly from graph                               │
│  - LLM integration (Gemini AI)                              │
│  - Streaming responses (SSE)                                │
│  - Graph persistence (SQLite)                               │
│  Port: 3001                                                 │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ API Call
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                    Google Gemini API                         │
│  - Gemini 2.5 Flash model                                   │
│  - Context-aware AI responses                               │
└─────────────────────────────────────────────────────────────┘
```

## API Endpoints

### Backend API

- `GET /api/health` - Health check
- `POST /api/generate` - Generate AI response (streaming)
- `POST /api/graphs` - Save graph
- `GET /api/graphs/:id` - Load graph by ID
- `GET /api/graphs` - List all graphs
- `DELETE /api/graphs/:id` - Delete graph

## Troubleshooting

### Backend won't start

- **Error**: `API_KEY is required`
  - Solution: Make sure you created the `.env` file in the `backend` directory with your API key

- **Error**: `Port 3001 already in use`
  - Solution: Change the `PORT` in your backend `.env` file

### Frontend can't connect to backend

- **Error**: Network errors in browser console
  - Solution: Make sure backend is running on port 3001
  - Solution: Check that `VITE_API_URL` in `.env.local` is set correctly

### Graph won't save

- **Error**: `Failed to save graph`
  - Solution: Check backend logs for database errors
  - Solution: Make sure `backend/data` directory has write permissions

## Development

### Backend Development

The backend uses `tsx watch` for hot-reload development:

```bash
cd backend
npm run dev
```

### Frontend Development

Vite provides hot module replacement (HMR):

```bash
npm run dev
```

### Building for Production

Backend:
```bash
cd backend
npm run build
npm start
```

Frontend:
```bash
npm run build
npm run preview
```

## Security Notes

✅ **Good practices in this setup:**
- API key is stored server-side only
- No sensitive data exposed to client
- CORS configured for development
- Database stored server-side

⚠️ **For production deployment:**
- Use environment-specific `.env` files
- Enable HTTPS
- Configure proper CORS origins
- Add authentication/authorization
- Use a production database (PostgreSQL, etc.)
- Implement rate limiting
- Add input validation/sanitization

## Database

The application uses SQLite for simplicity. Database file location: `backend/data/graphs.db`

### Viewing the Database

You can use any SQLite viewer:
- [DB Browser for SQLite](https://sqlitebrowser.org/)
- [SQLite Viewer (VS Code Extension)](https://marketplace.visualstudio.com/items?itemName=alexcvzz.vscode-sqlite)

## Need Help?

- Check the backend logs in the terminal where you ran `npm run dev`
- Check browser console for frontend errors
- Review the README.md for usage instructions
