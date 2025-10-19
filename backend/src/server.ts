import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { initDatabase, saveGraph, loadGraph, listGraphs, deleteGraph } from './database.js';
import { initGemini, generateResponseStream } from './geminiService.js';
import { getContextForNode } from './contextService.js';
import { getContextForNode as getEnhancedContext, updateNodeRelationships } from './enhancedContextService.js';
import { initEmbeddingService, generateEmbedding, updateNodeEmbedding } from './embeddingService.js';
import { reparentNode, removeNode, mergeNodes, splitNode, updateEdgeWeights, recomputeAllEmbeddings, findCycles, breakCycles, deleteEdges, deleteNodes } from './graphOperations.js';
import { setupCollaborationServer, getRoomStats } from './collaborationServer.js';
import { GenerateRequest, SaveGraphRequest, SaveGraphResponse, EmbeddingRequest, EmbeddingResponse, SimilaritySearchRequest, SimilaritySearchResponse, ContextPropagationConfig } from './types.js';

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
initEmbeddingService(process.env.API_KEY || process.env.GEMINI_API_KEY!);

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Generate AI response with streaming
app.post('/api/generate', async (req: Request, res: Response) => {
  try {
    const { nodeId, prompt, graphState, contextMode = 'short', maxParents = 10, topK = 5 } = req.body as GenerateRequest;

    if (!nodeId || !prompt || !graphState) {
      res.status(400).json({ error: 'Missing required fields: nodeId, prompt, graphState' });
      return;
    }

    // Update node relationships
    const updatedGraphState = updateNodeRelationships(graphState);

    // Get conversation context using enhanced context service
    const config: ContextPropagationConfig = {
      mode: contextMode,
      maxParents,
      topK,
      useWeights: true,
      includeTimestamps: true,
      scope: 'ancestors_with_fallback'
    };

    const context = await getEnhancedContext(nodeId, updatedGraphState, config);
    
    console.log(`🔍 Generating for node: ${nodeId} (mode: ${contextMode})`);
    console.log(`📊 Graph has ${updatedGraphState.nodes.length} nodes, ${updatedGraphState.edges.length} edges`);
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

// Generate embedding for text
app.post('/api/embedding', async (req: Request, res: Response) => {
  try {
    const { text, nodeId } = req.body as EmbeddingRequest;

    if (!text) {
      res.status(400).json({ error: 'Missing required field: text' });
      return;
    }

    const embedding = await generateEmbedding(text);
    res.json({ embedding, nodeId } as EmbeddingResponse);
  } catch (error) {
    console.error('Embedding endpoint error:', error);
    res.status(500).json({ error: 'Failed to generate embedding' });
  }
});

// Search for similar nodes
app.post('/api/similarity', async (req: Request, res: Response) => {
  try {
    const { nodeId, topK, graphState } = req.body as SimilaritySearchRequest;

    if (!nodeId || !graphState) {
      res.status(400).json({ error: 'Missing required fields: nodeId, graphState' });
      return;
    }

    const currentNode = graphState.nodes.find(n => n.id === nodeId)?.data;
    if (!currentNode) {
      res.status(404).json({ error: 'Node not found' });
      return;
    }

    // Generate embedding if not exists
    let queryEmbedding = currentNode.embedding;
    if (!queryEmbedding) {
      queryEmbedding = await generateEmbedding(`${currentNode.prompt}\n\n${currentNode.response}`.trim());
    }

    // Search for similar nodes
    const { vectorDB } = await import('./vectorDatabase.js');
    const similarNodes = await vectorDB.searchSimilar(queryEmbedding, topK || 5);

    const response: SimilaritySearchResponse = {
      similarNodes: similarNodes.map(({ nodeId, nodeData, similarity }) => ({
        nodeId,
        text: nodeData.text,
        similarity
      }))
    };

    res.json(response);
  } catch (error) {
    console.error('Similarity search endpoint error:', error);
    res.status(500).json({ error: 'Failed to search similar nodes' });
  }
});

// Update node embedding
app.post('/api/update-embedding', async (req: Request, res: Response) => {
  try {
    const { nodeData } = req.body;

    if (!nodeData) {
      res.status(400).json({ error: 'Missing required field: nodeData' });
      return;
    }

    const updatedNode = await updateNodeEmbedding(nodeData);
    res.json(updatedNode);
  } catch (error) {
    console.error('Update embedding endpoint error:', error);
    res.status(500).json({ error: 'Failed to update embedding' });
  }
});

// Graph operations endpoints

// Reparent a node
app.post('/api/graph/reparent', (req: Request, res: Response) => {
  try {
    const { graphState, nodeId, newParentIds, weights } = req.body;

    if (!graphState || !nodeId || !newParentIds) {
      res.status(400).json({ error: 'Missing required fields: graphState, nodeId, newParentIds' });
      return;
    }

    const updatedGraph = reparentNode(graphState, nodeId, newParentIds, weights || {});
    res.json(updatedGraph);
  } catch (error) {
    console.error('Reparent node error:', error);
    res.status(500).json({ error: 'Failed to reparent node' });
  }
});

// Remove a node
app.post('/api/graph/remove-node', (req: Request, res: Response) => {
  try {
    const { graphState, nodeId } = req.body;

    if (!graphState || !nodeId) {
      res.status(400).json({ error: 'Missing required fields: graphState, nodeId' });
      return;
    }

    const updatedGraph = removeNode(graphState, nodeId);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Remove node error:', error);
    res.status(500).json({ error: 'Failed to remove node' });
  }
});

// Merge two nodes
app.post('/api/graph/merge-nodes', async (req: Request, res: Response) => {
  try {
    const { graphState, sourceNodeId, targetNodeId } = req.body;

    if (!graphState || !sourceNodeId || !targetNodeId) {
      res.status(400).json({ error: 'Missing required fields: graphState, sourceNodeId, targetNodeId' });
      return;
    }

    const updatedGraph = await mergeNodes(graphState, sourceNodeId, targetNodeId);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Merge nodes error:', error);
    res.status(500).json({ error: 'Failed to merge nodes' });
  }
});

// Split a node
app.post('/api/graph/split-node', (req: Request, res: Response) => {
  try {
    const { graphState, nodeId, splitPoints } = req.body;

    if (!graphState || !nodeId || !splitPoints) {
      res.status(400).json({ error: 'Missing required fields: graphState, nodeId, splitPoints' });
      return;
    }

    const updatedGraph = splitNode(graphState, nodeId, splitPoints);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Split node error:', error);
    res.status(500).json({ error: 'Failed to split node' });
  }
});

// Update edge weights
app.post('/api/graph/update-weights', (req: Request, res: Response) => {
  try {
    const { graphState, edgeUpdates } = req.body;

    if (!graphState || !edgeUpdates) {
      res.status(400).json({ error: 'Missing required fields: graphState, edgeUpdates' });
      return;
    }

    const updatedGraph = updateEdgeWeights(graphState, edgeUpdates);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Update weights error:', error);
    res.status(500).json({ error: 'Failed to update weights' });
  }
});

// Delete edges by IDs
app.post('/api/graph/delete-edges', (req: Request, res: Response) => {
  try {
    const { graphState, edgeIds } = req.body as { graphState: any; edgeIds: string[] };
    if (!graphState || !Array.isArray(edgeIds)) {
      res.status(400).json({ error: 'Missing required fields: graphState, edgeIds' });
      return;
    }
    const updatedGraph = deleteEdges(graphState, edgeIds);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Delete edges error:', error);
    res.status(500).json({ error: 'Failed to delete edges' });
  }
});

// Delete multiple nodes by IDs
app.post('/api/graph/delete-nodes', (req: Request, res: Response) => {
  try {
    const { graphState, nodeIds } = req.body as { graphState: any; nodeIds: string[] };
    if (!graphState || !Array.isArray(nodeIds)) {
      res.status(400).json({ error: 'Missing required fields: graphState, nodeIds' });
      return;
    }
    const updatedGraph = deleteNodes(graphState, nodeIds);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Delete nodes error:', error);
    res.status(500).json({ error: 'Failed to delete nodes' });
  }
});

// Recompute all embeddings
app.post('/api/graph/recompute-embeddings', async (req: Request, res: Response) => {
  try {
    const { graphState } = req.body;

    if (!graphState) {
      res.status(400).json({ error: 'Missing required field: graphState' });
      return;
    }

    const updatedGraph = await recomputeAllEmbeddings(graphState);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Recompute embeddings error:', error);
    res.status(500).json({ error: 'Failed to recompute embeddings' });
  }
});

// Explicitly (re)initialize FAISS with current graph nodes and await completion
app.post('/api/vector/initialize', async (req: Request, res: Response) => {
  try {
    const { graphState } = req.body;
    if (!graphState || !graphState.nodes) {
      res.status(400).json({ error: 'Missing required field: graphState' });
      return;
    }
    const { vectorDB } = await import('./vectorDatabase.js');
    const nodeDataList = graphState.nodes.map((n: any) => n.data);
    await vectorDB.initialize(nodeDataList);
    res.json({ status: 'ok', upserted: nodeDataList.filter((d: any) => Array.isArray(d.embedding)).length });
  } catch (error) {
    console.error('Vector initialize error:', error);
    res.status(500).json({ error: 'Failed to initialize vector database' });
  }
});

// Debug: vector database stats (node map count) and IDs present
app.get('/api/vector/debug-stats', async (req: Request, res: Response) => {
  try {
    const { vectorDB } = await import('./vectorDatabase.js');
    const nodes = vectorDB.getAllNodes();
    res.json({ nodeCount: nodes.length, ids: nodes.map(n => n.id) });
  } catch (error) {
    console.error('Vector debug-stats error:', error);
    res.status(500).json({ error: 'Failed to get vector stats' });
  }
});

// Debug: embed provided text and run FAISS search, return raw backend results
app.post('/api/vector/search', async (req: Request, res: Response) => {
  try {
    const { text, topK = 5 } = req.body as { text: string; topK?: number };
    if (!text) {
      res.status(400).json({ error: 'Missing required field: text' });
      return;
    }
    const { vectorDB } = await import('./vectorDatabase.js');
    const embedding = await generateEmbedding(text);
    const results = await vectorDB.searchSimilar(embedding, topK);
    res.json({ count: results.length, results });
  } catch (error) {
    console.error('Vector text search error:', error);
    res.status(500).json({ error: 'Failed to search with text' });
  }
});

// Find cycles
app.post('/api/graph/find-cycles', (req: Request, res: Response) => {
  try {
    const { graphState } = req.body;

    if (!graphState) {
      res.status(400).json({ error: 'Missing required field: graphState' });
      return;
    }

    const cycles = findCycles(graphState);
    res.json({ cycles });
  } catch (error) {
    console.error('Find cycles error:', error);
    res.status(500).json({ error: 'Failed to find cycles' });
  }
});

// Break cycles
app.post('/api/graph/break-cycles', (req: Request, res: Response) => {
  try {
    const { graphState } = req.body;

    if (!graphState) {
      res.status(400).json({ error: 'Missing required field: graphState' });
      return;
    }

    const updatedGraph = breakCycles(graphState);
    res.json(updatedGraph);
  } catch (error) {
    console.error('Break cycles error:', error);
    res.status(500).json({ error: 'Failed to break cycles' });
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
