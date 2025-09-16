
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

// Represents a single turn in a chat conversation for the Gemini API.
export type ChatTurn = {
    role: 'user' | 'model';
    parts: { text: string }[];
};

export interface Edge {
  id: string;
  source: string;
  target: string;
  animated?: boolean;
  style?: Record<string, any>;
  weight?: number; // Weight for context propagation
}
