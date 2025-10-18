// Shared types between frontend and backend

export enum NodeState {
  EDITING = 'EDITING',
  LOADING = 'LOADING',
  GENERATED = 'GENERATED',
}

export interface NodeData {
  id: string;
  prompt: string;
  response: string;
  state: NodeState;
  contextPath: string;
  // Enhanced fields for context propagation
  embedding?: number[]; // Vector representation of the text
  parents: string[]; // List of parent node IDs
  children: string[]; // List of child node IDs
  weightMap: Record<string, number>; // Map of parent ID -> weight for weighted merge
  timestamp: string; // ISO timestamp for chronological relevance
  text: string; // Combined text (prompt + response) for embedding
}

export interface Node {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: NodeData;
}

export interface Edge {
  id: string;
  source: string;
  target: string;
  animated?: boolean;
  style?: Record<string, any>;
  weight?: number; // Weight for context propagation
}

export interface GraphState {
  id?: string;
  nodes: Node[];
  edges: Edge[];
  createdAt?: string;
  updatedAt?: string;
}

export type ChatTurn = {
  role: 'user' | 'model';
  parts: { text: string }[];
};

export interface GenerateRequest {
  nodeId: string;
  prompt: string;
  graphState: GraphState;
  contextMode?: 'short' | 'long'; // Context propagation mode
  maxParents?: number; // Max parents for short-term context
  topK?: number; // Top-k similar nodes for long-term context
}

export interface SaveGraphRequest {
  graphState: GraphState;
}

export interface SaveGraphResponse {
  id: string;
  message: string;
}

// New types for vector operations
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

// Context propagation types
export interface ContextPropagationConfig {
  mode: 'short' | 'long';
  maxParents: number;
  topK: number;
  useWeights: boolean;
  includeTimestamps: boolean;
  // New: control candidate scope for long-term context
  // - 'global': search entire graph
  // - 'ancestors': restrict to ancestor subgraph only
  // - 'ancestors_with_fallback': prefer ancestors, then fill from global
  scope?: 'global' | 'ancestors' | 'ancestors_with_fallback';
}
