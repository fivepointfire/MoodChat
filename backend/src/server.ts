import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { initDatabase, saveGraph, loadGraph, listGraphs, deleteGraph } from './database.js';
import { initGemini, generateResponseStream } from './geminiService.js';
import { getContextForNode } from './contextService.js';
import { setupCollaborationServer, getRoomStats } from './collaborationServer.js';
import { GenerateRequest, SaveGraphRequest, SaveGraphResponse } from './types.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const DATABASE_PATH = process.env.DATABASE_PATH || './data/graphs.db';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize services
initDatabase(DATABASE_PATH);
initGemini(process.env.API_KEY || process.env.GEMINI_API_KEY!);

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Generate AI response with streaming
app.post('/api/generate', async (req: Request, res: Response) => {
  try {
    const { nodeId, prompt, graphState } = req.body as GenerateRequest;

    if (!nodeId || !prompt || !graphState) {
      res.status(400).json({ error: 'Missing required fields: nodeId, prompt, graphState' });
      return;
    }

    // Get conversation context from graph
    const context = getContextForNode(nodeId, graphState);
    
    console.log(`🔍 Generating for node: ${nodeId}`);
    console.log(`📊 Graph has ${graphState.nodes.length} nodes, ${graphState.edges.length} edges`);
    console.log(`💬 Context turns: ${context.length}`);

    // Set up Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      const stream = generateResponseStream(context, prompt);
      
      for await (const chunk of stream) {
        // Send chunk as SSE
        res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
      }

      // Send completion signal
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error('Streaming error:', error);
      res.write(`data: ${JSON.stringify({ error: 'Failed to generate response' })}\n\n`);
      res.end();
    }
  } catch (error) {
    console.error('Generate endpoint error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

// Save graph
app.post('/api/graphs', (req: Request, res: Response) => {
  try {
    const { graphState } = req.body as SaveGraphRequest;

    if (!graphState || !graphState.nodes || !graphState.edges) {
      res.status(400).json({ error: 'Invalid graph state' });
      return;
    }

    const id = saveGraph(graphState);
    res.json({ id, message: 'Graph saved successfully' } as SaveGraphResponse);
  } catch (error) {
    console.error('Save graph error:', error);
    res.status(500).json({ error: 'Failed to save graph' });
  }
});

// Load graph
app.get('/api/graphs/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const graph = loadGraph(id);

    if (!graph) {
      res.status(404).json({ error: 'Graph not found' });
      return;
    }

    res.json(graph);
  } catch (error) {
    console.error('Load graph error:', error);
    res.status(500).json({ error: 'Failed to load graph' });
  }
});

// List all graphs
app.get('/api/graphs', (req: Request, res: Response) => {
  try {
    const graphs = listGraphs();
    res.json(graphs);
  } catch (error) {
    console.error('List graphs error:', error);
    res.status(500).json({ error: 'Failed to list graphs' });
  }
});

// Delete graph
app.delete('/api/graphs/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const deleted = deleteGraph(id);

    if (!deleted) {
      res.status(404).json({ error: 'Graph not found' });
      return;
    }

    res.json({ message: 'Graph deleted successfully' });
  } catch (error) {
    console.error('Delete graph error:', error);
    res.status(500).json({ error: 'Failed to delete graph' });
  }
});

// Add collaboration stats endpoint
app.get('/api/collaboration/stats', (req: Request, res: Response) => {
  const stats = getRoomStats();
  res.json(stats);
});

// Create HTTP server and attach WebSocket
const httpServer = createServer(app);
setupCollaborationServer(httpServer);

// Start server
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Database: ${DATABASE_PATH}`);
  console.log(`🔗 WebSocket collaboration on ws://localhost:${PORT}/collaboration`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down gracefully...');
  httpServer.close();
  process.exit(0);
});
