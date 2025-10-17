import { GoogleGenAI } from '@google/genai';
import { NodeData } from './types.js';

let ai: GoogleGenAI | null = null;

export function initEmbeddingService(apiKey: string) {
  if (!apiKey) {
    throw new Error('API_KEY is required for embedding service');
  }
  ai = new GoogleGenAI({ apiKey });
  console.log('✅ Embedding service initialized');
}

/**
 * Generate embedding for text using Gemini's text-embedding-004 model
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  if (!ai) {
    throw new Error('Embedding service not initialized');
  }

  try {
    // Use current SDK signature: a single `contents` item with parts/text
    // Support both legacy and current response shapes on readback.
    const result: any = await (ai as any).models.embedContent({
      model: 'text-embedding-004',
      contents: [
        { role: 'user', parts: [{ text }] }
      ]
    });

    const embedding: number[] =
      result?.embedding?.values ?? // older shape
      result?.embeddings?.[0]?.values; // current shape
    if (!embedding || embedding.length === 0) {
      throw new Error('No embedding returned from API');
    }

    console.log(`✅ Generated embedding with ${embedding.length} dimensions`);
    return embedding;
  } catch (error) {
    console.error('Error generating embedding:', error);
    throw error;
  }
}

/**
 * Generate embedding for a node's combined text (prompt + response)
 */
export async function generateNodeEmbedding(node: NodeData): Promise<number[]> {
  const combinedText = `${node.prompt}\n\n${node.response}`.trim();
  return generateEmbedding(combinedText);
}

/**
 * Update a node's embedding and text
 */
export async function updateNodeEmbedding(node: NodeData): Promise<NodeData> {
  try {
    const embedding = await generateNodeEmbedding(node);
    const text = `${node.prompt}\n\n${node.response}`.trim();
    
    return {
      ...node,
      embedding,
      text,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error(`Error updating embedding for node ${node.id}:`, error);
    return {
      ...node,
      text: `${node.prompt}\n\n${node.response}`.trim(),
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Batch generate embeddings for multiple nodes
 */
export async function batchGenerateEmbeddings(nodes: NodeData[]): Promise<NodeData[]> {
  const results: NodeData[] = [];
  
  for (const node of nodes) {
    try {
      const updatedNode = await updateNodeEmbedding(node);
      results.push(updatedNode);
    } catch (error) {
      console.error(`Error processing node ${node.id}:`, error);
      // Add node without embedding
      results.push({
        ...node,
        text: `${node.prompt}\n\n${node.response}`.trim(),
        timestamp: new Date().toISOString()
      });
    }
  }
  
  return results;
}
