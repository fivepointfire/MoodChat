import { ChatTurn } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export interface GraphState {
  id?: string;
  nodes: any[];
  edges: any[];
}

/**
 * Generate AI response via backend with streaming
 */
export async function* generateResponseStream(
  history: ChatTurn[], 
  prompt: string,
  nodeId: string,
  graphState: GraphState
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
