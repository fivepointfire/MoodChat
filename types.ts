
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

// Represents a single turn in a chat conversation for the Gemini API.
export type ChatTurn = {
    role: 'user' | 'model';
    parts: { text: string }[];
};
