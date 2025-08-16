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
}

export interface SaveGraphRequest {
  graphState: GraphState;
}

export interface SaveGraphResponse {
  id: string;
  message: string;
}
