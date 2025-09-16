import { IndexFlatL2 } from 'faiss-node';
import { NodeData } from './types.js';

export class VectorDatabase {
  private index: IndexFlatL2 | null = null;
  private nodeMap: Map<number, string> = new Map(); // index -> nodeId
  private nodeDataMap: Map<string, NodeData> = new Map(); // nodeId -> NodeData
  private dimension: number = 768; // Default embedding dimension for text-embedding-004

  constructor(dimension: number = 768) {
    this.dimension = dimension;
  }

  /**
   * Initialize the vector database with existing nodes
   */
  initialize(nodes: NodeData[]): void {
    if (nodes.length === 0) {
      this.index = new IndexFlatL2(this.dimension);
      return;
    }

    const embeddings: number[][] = [];
    nodes.forEach((node, idx) => {
      if (node.embedding && node.embedding.length === this.dimension) {
        embeddings.push(node.embedding);
        this.nodeMap.set(idx, node.id);
        this.nodeDataMap.set(node.id, node);
      }
    });

    if (embeddings.length > 0) {
      this.index = new IndexFlatL2(this.dimension);
      this.index.add(embeddings);
      console.log(`✅ Vector database initialized with ${embeddings.length} embeddings`);
    } else {
      this.index = new IndexFlatL2(this.dimension);
      console.log('✅ Vector database initialized (empty)');
    }
  }

  /**
   * Add a node with its embedding to the vector database
   */
  addNode(node: NodeData): void {
    if (!node.embedding || node.embedding.length !== this.dimension) {
      console.warn(`⚠️ Node ${node.id} has invalid embedding, skipping vector database`);
      return;
    }

    if (!this.index) {
      this.index = new IndexFlatL2(this.dimension);
    }

    const currentSize = this.index.ntotal();
    this.index.add([node.embedding]);
    this.nodeMap.set(currentSize, node.id);
    this.nodeDataMap.set(node.id, node);
    
    console.log(`✅ Added node ${node.id} to vector database (total: ${currentSize + 1})`);
  }

  /**
   * Update a node's embedding in the vector database
   */
  updateNode(node: NodeData): void {
    if (!node.embedding || node.embedding.length !== this.dimension) {
      console.warn(`⚠️ Node ${node.id} has invalid embedding, skipping vector database update`);
      return;
    }

    // Find the index of the node
    let nodeIndex = -1;
    for (const [index, nodeId] of this.nodeMap.entries()) {
      if (nodeId === node.id) {
        nodeIndex = index;
        break;
      }
    }

    if (nodeIndex === -1) {
      // Node not found, add it
      this.addNode(node);
      return;
    }

    // Update the embedding at the specific index
    // Note: FAISS doesn't support direct updates, so we need to rebuild
    this.rebuildIndex();
    this.nodeDataMap.set(node.id, node);
    
    console.log(`✅ Updated node ${node.id} in vector database`);
  }

  /**
   * Remove a node from the vector database
   */
  removeNode(nodeId: string): void {
    const nodeIndex = this.findNodeIndex(nodeId);
    if (nodeIndex === -1) {
      console.warn(`⚠️ Node ${nodeId} not found in vector database`);
      return;
    }

    // FAISS doesn't support direct removal, so we rebuild without this node
    this.rebuildIndex();
    this.nodeDataMap.delete(nodeId);
    
    console.log(`✅ Removed node ${nodeId} from vector database`);
  }

  /**
   * Search for similar nodes using vector similarity
   */
  searchSimilar(queryEmbedding: number[], topK: number = 5): Array<{
    nodeId: string;
    nodeData: NodeData;
    similarity: number;
  }> {
    if (!this.index || this.index.ntotal() === 0) {
      return [];
    }

    if (queryEmbedding.length !== this.dimension) {
      console.warn(`⚠️ Query embedding dimension mismatch: expected ${this.dimension}, got ${queryEmbedding.length}`);
      return [];
    }

    try {
      const { distances, labels } = this.index.search([queryEmbedding], topK);
      
      const results: Array<{
        nodeId: string;
        nodeData: NodeData;
        similarity: number;
      }> = [];

      for (let i = 0; i < labels[0].length; i++) {
        const nodeIndex = labels[0][i];
        const distance = distances[0][i];
        const nodeId = this.nodeMap.get(nodeIndex);
        
        if (nodeId) {
          const nodeData = this.nodeDataMap.get(nodeId);
          if (nodeData) {
            // Convert distance to similarity (lower distance = higher similarity)
            const similarity = 1 / (1 + distance);
            results.push({
              nodeId,
              nodeData,
              similarity
            });
          }
        }
      }

      return results;
    } catch (error) {
      console.error('Error searching vector database:', error);
      return [];
    }
  }

  /**
   * Get all nodes in the database
   */
  getAllNodes(): NodeData[] {
    return Array.from(this.nodeDataMap.values());
  }

  /**
   * Get node count
   */
  getNodeCount(): number {
    return this.nodeDataMap.size;
  }

  /**
   * Clear all data
   */
  clear(): void {
    this.index = new IndexFlatL2(this.dimension);
    this.nodeMap.clear();
    this.nodeDataMap.clear();
    console.log('✅ Vector database cleared');
  }

  /**
   * Find the index of a node in the vector database
   */
  private findNodeIndex(nodeId: string): number {
    for (const [index, id] of this.nodeMap.entries()) {
      if (id === nodeId) {
        return index;
      }
    }
    return -1;
  }

  /**
   * Rebuild the entire index (used for updates/removals)
   */
  private rebuildIndex(): void {
    const allNodes = Array.from(this.nodeDataMap.values());
    const embeddings: number[][] = [];
    
    this.nodeMap.clear();
    
    allNodes.forEach((node, idx) => {
      if (node.embedding && node.embedding.length === this.dimension) {
        embeddings.push(node.embedding);
        this.nodeMap.set(idx, node.id);
      }
    });

    if (embeddings.length > 0) {
      this.index = new IndexFlatL2(this.dimension);
      this.index.add(embeddings);
    } else {
      this.index = new IndexFlatL2(this.dimension);
    }
  }
}

// Global vector database instance
export const vectorDB = new VectorDatabase();
