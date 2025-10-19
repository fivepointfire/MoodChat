import { ChatTurn } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export interface GraphState {
  id?: string;
  nodes: any[];
  edges: any[];
}

export interface EmbeddingRequest {
  text: string;
  nodeId: string;
}

export interface EmbeddingResponse {
  embedding: number[];
  nodeId: string;
}

export interface SimilaritySearchRequest {
  nodeId: string;
  topK: number;
  graphState: GraphState;
}

export interface SimilaritySearchResponse {
  similarNodes: Array<{
    nodeId: string;
    text: string;
    similarity: number;
  }>;
}

/**
 * Generate AI response via backend with streaming
 */
export async function* generateResponseStream(
  history: ChatTurn[], 
  prompt: string,
  nodeId: string,
  graphState: GraphState,
  contextMode: 'short' | 'long' = 'short',
  maxParents: number = 10,
  topK: number = 5
): AsyncGenerator<string, void, unknown> {
  const response = await fetch(`${API_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      nodeId,
      prompt,
      graphState,
      contextMode,
      maxParents,
      topK,
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('No response body');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      
      // Keep the last incomplete line in the buffer
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.error) {
              throw new Error(data.error);
            }
            
            if (data.done) {
              return;
            }
            
            if (data.text) {
              yield data.text;
            }
          } catch (e) {
            console.error('Error parsing SSE data:', e);
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Save graph to backend
 */
export async function saveGraph(graphState: GraphState): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/graphs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState }),
  });

  if (!response.ok) {
    throw new Error('Failed to save graph');
  }

  const data = await response.json();
  return data.id;
}

/**
 * Load graph from backend
 */
export async function loadGraph(id: string): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graphs/${id}`);

  if (!response.ok) {
    throw new Error('Failed to load graph');
  }

  return response.json();
}

/**
 * List all saved graphs
 */
export async function listGraphs(): Promise<Array<{ id: string; createdAt: string; updatedAt: string; nodeCount: number }>> {
  const response = await fetch(`${API_BASE_URL}/api/graphs`);

  if (!response.ok) {
    throw new Error('Failed to list graphs');
  }

  return response.json();
}

/**
 * Delete a graph
 */
export async function deleteGraph(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/graphs/${id}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete graph');
  }
}

/**
 * Generate embedding for text
 */
export async function generateEmbedding(text: string, nodeId: string): Promise<EmbeddingResponse> {
  const response = await fetch(`${API_BASE_URL}/api/embedding`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text, nodeId }),
  });

  if (!response.ok) {
    throw new Error('Failed to generate embedding');
  }

  return response.json();
}

/**
 * Search for similar nodes
 */
export async function searchSimilarNodes(
  nodeId: string, 
  graphState: GraphState, 
  topK: number = 5
): Promise<SimilaritySearchResponse> {
  const response = await fetch(`${API_BASE_URL}/api/similarity`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ nodeId, topK, graphState }),
  });

  if (!response.ok) {
    throw new Error('Failed to search similar nodes');
  }

  return response.json();
}

/**
 * Update node embedding
 */
export async function updateNodeEmbedding(nodeData: any): Promise<any> {
  const response = await fetch(`${API_BASE_URL}/api/update-embedding`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ nodeData }),
  });

  if (!response.ok) {
    throw new Error('Failed to update embedding');
  }

  return response.json();
}

/**
 * Graph operations
 */

// Reparent a node
export async function reparentNode(
  graphState: GraphState,
  nodeId: string,
  newParentIds: string[],
  weights: Record<string, number> = {}
): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/reparent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState, nodeId, newParentIds, weights }),
  });

  if (!response.ok) {
    throw new Error('Failed to reparent node');
  }

  return response.json();
}

// Remove a node
export async function removeNode(graphState: GraphState, nodeId: string): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/remove-node`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState, nodeId }),
  });

  if (!response.ok) {
    throw new Error('Failed to remove node');
  }

  return response.json();
}

// Merge two nodes
export async function mergeNodes(
  graphState: GraphState,
  sourceNodeId: string,
  targetNodeId: string
): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/merge-nodes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState, sourceNodeId, targetNodeId }),
  });

  if (!response.ok) {
    throw new Error('Failed to merge nodes');
  }

  return response.json();
}

// Split a node
export async function splitNode(
  graphState: GraphState,
  nodeId: string,
  splitPoints: Array<{ prompt: string; response: string }>
): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/split-node`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState, nodeId, splitPoints }),
  });

  if (!response.ok) {
    throw new Error('Failed to split node');
  }

  return response.json();
}

// Update edge weights
export async function updateEdgeWeights(
  graphState: GraphState,
  edgeUpdates: Array<{ edgeId: string; weight: number }>
): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/update-weights`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState, edgeUpdates }),
  });

  if (!response.ok) {
    throw new Error('Failed to update weights');
  }

  return response.json();
}

// Recompute all embeddings
export async function recomputeAllEmbeddings(graphState: GraphState): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/recompute-embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState }),
  });

  if (!response.ok) {
    throw new Error('Failed to recompute embeddings');
  }

  return response.json();
}

// Find cycles
export async function findCycles(graphState: GraphState): Promise<{ cycles: string[][] }> {
  const response = await fetch(`${API_BASE_URL}/api/graph/find-cycles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState }),
  });

  if (!response.ok) {
    throw new Error('Failed to find cycles');
  }

  return response.json();
}

// Break cycles
export async function breakCycles(graphState: GraphState): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/break-cycles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ graphState }),
  });

  if (!response.ok) {
    throw new Error('Failed to break cycles');
  }

  return response.json();
}

// Delete edges by IDs
export async function deleteEdgesApi(graphState: GraphState, edgeIds: string[]): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/delete-edges`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graphState, edgeIds })
  });
  if (!response.ok) {
    throw new Error('Failed to delete edges');
  }
  return response.json();
}

// Delete multiple nodes by IDs
export async function deleteNodesApi(graphState: GraphState, nodeIds: string[]): Promise<GraphState> {
  const response = await fetch(`${API_BASE_URL}/api/graph/delete-nodes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graphState, nodeIds })
  });
  if (!response.ok) {
    throw new Error('Failed to delete nodes');
  }
  return response.json();
}