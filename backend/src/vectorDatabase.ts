import { NodeData } from './types.js';
import fetch from 'node-fetch';

const FAISS_URL = process.env.FAISS_URL || 'http://localhost:6333';

export class VectorDatabase {
  private nodeDataMap: Map<string, NodeData> = new Map(); // nodeId -> NodeData
  private dimension: number = 768; // Default embedding dimension for text-embedding-004

  constructor(dimension: number = 768) {
    this.dimension = dimension;
  }

  // Initialize the vector database with existing nodes
  async initialize(nodes: NodeData[]): Promise<void> {
    this.nodeDataMap.clear();
    await this.ensureIndex();

    const points = [] as Array<{ id: string; vector: number[]; payload?: any }>;
    for (const node of nodes) {
      if (node.embedding && node.embedding.length === this.dimension) {
        this.nodeDataMap.set(node.id, node);
        points.push({ id: node.id, vector: node.embedding, payload: { text: node.text } });
      }
    }
    if (points.length) {
      await this.upsert(points);
    }
    console.log(`✅ Vector database initialized with ${points.length} embeddings (FAISS service)`);
  }

  // Add a node with its embedding to the vector database
  async addNode(node: NodeData): Promise<void> {
    if (!node.embedding || node.embedding.length !== this.dimension) {
      console.warn(`⚠️ Node ${node.id} has invalid embedding, skipping vector database`);
      return;
    }
    this.nodeDataMap.set(node.id, node);
    await this.upsert([{ id: node.id, vector: node.embedding, payload: { text: node.text } }]);
    console.log(`✅ Added node ${node.id} to vector database (total: ${this.nodeDataMap.size})`);
  }

  // Update a node's embedding in the vector database
  async updateNode(node: NodeData): Promise<void> {
    if (!node.embedding || node.embedding.length !== this.dimension) {
      console.warn(`⚠️ Node ${node.id} has invalid embedding, skipping vector database update`);
      return;
    }
    this.nodeDataMap.set(node.id, node);
    await this.upsert([{ id: node.id, vector: node.embedding, payload: { text: node.text } }]);
    console.log(`✅ Updated node ${node.id} in vector database`);
  }

  // Remove a node from the vector database
  async removeNode(nodeId: string): Promise<void> {
    this.nodeDataMap.delete(nodeId);
    await this.request('/remove', { ids: [nodeId] });
    console.log(`✅ Removed node ${nodeId} from vector database`);
  }

  // Search for similar nodes using cosine similarity
  async searchSimilar(queryEmbedding: number[], topK: number = 5): Promise<Array<{
    nodeId: string;
    nodeData: NodeData;
    similarity: number;
  }>> {
    if (!queryEmbedding || queryEmbedding.length !== this.dimension) {
      console.warn(`⚠️ Query embedding dimension mismatch: expected ${this.dimension}, got ${queryEmbedding?.length}`);
      return [];
    }
    await this.ensureIndex();
    const res = await this.request('/search', { vector: queryEmbedding, top_k: topK });
    const results: Array<{ nodeId: string; nodeData: NodeData; similarity: number }> = [];
    for (const item of res.results || []) {
      const id = String(item.id);
      const nodeData = this.nodeDataMap.get(id);
      if (nodeData) {
        results.push({ nodeId: id, nodeData, similarity: item.similarity as number });
      }
    }
    return results;
  }

  // Get all nodes in the database
  getAllNodes(): NodeData[] {
    return Array.from(this.nodeDataMap.values());
  }

  // Get node count
  getNodeCount(): number {
    return this.nodeDataMap.size;
  }

  // Clear all data
  async clear(): Promise<void> {
    this.nodeDataMap.clear();
    await this.request('/clear', {});
    console.log('✅ Vector database cleared');
  }

  private async ensureIndex(): Promise<void> {
    // Check current FAISS status; only (re)initialize if needed
    try {
      const stats = await this.requestGet('/stats');
      const isInitialized = !!stats && stats.initialized === true;
      const dimMatches = stats && Number(stats.dimension) === this.dimension;
      if (isInitialized && dimMatches) {
        return;
      }
    } catch {
      // If stats fails, fall through to init
    }
    await this.request('/init', { dimension: this.dimension, metric: 'cosine' });
  }

  private async upsert(points: Array<{ id: string; vector: number[]; payload?: any }>): Promise<void> {
    await this.request('/upsert', { points });
  }

  private async request(path: string, body: any): Promise<any> {
    const resp = await fetch(`${FAISS_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } as any);
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`FAISS service error ${resp.status}: ${text}`);
    }
    try {
      return await resp.json();
    } catch {
      return {};
    }
  }

  private async requestGet(path: string): Promise<any> {
    const resp = await fetch(`${FAISS_URL}${path}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' }
    } as any);
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`FAISS service error ${resp.status}: ${text}`);
    }
    try {
      return await resp.json();
    } catch {
      return {};
    }
  }
}

// Global vector database instance
export const vectorDB = new VectorDatabase();
