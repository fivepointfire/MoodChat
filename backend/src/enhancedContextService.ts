import { GraphState, ChatTurn, NodeState, Edge, NodeData, ContextPropagationConfig } from './types.js';
import { vectorDB } from './vectorDatabase.js';
import { generateEmbedding } from './embeddingService.js';

/**
 * Enhanced context service with both short-term and long-term context propagation
 */

/**
 * Find all ancestor paths for a given node.
 * Returns paths from root nodes down to the target node.
 */
function findAncestorPaths(nodeId: string, edges: Edge[]): string[][] {
  const paths: string[][] = [];

  function traverse(currId: string, path: string[]) {
    if (path.includes(currId)) {
      return; // Cycle detection
    }

    const newPath = [currId, ...path];
    const incomingEdges = edges.filter(e => e.target === currId);

    if (incomingEdges.length === 0) {
      paths.push(newPath);
      return;
    }

    for (const edge of incomingEdges) {
      traverse(edge.source, newPath);
    }
  }

  traverse(nodeId, []);
  // The paths are built target -> root, so we reverse them to get root -> target
  return paths.map(p => p.reverse());
}

/**
 * Get parent nodes for a given node
 */
function getParentNodes(nodeId: string, graphState: GraphState): NodeData[] {
  const incomingEdges = graphState.edges.filter(e => e.target === nodeId);
  const parentNodes: NodeData[] = [];
  
  for (const edge of incomingEdges) {
    const parentNode = graphState.nodes.find(n => n.id === edge.source);
    if (parentNode?.data) {
      parentNodes.push(parentNode.data);
    }
  }
  
  return parentNodes;
}

/**
 * Short-term context: Direct text passing for small/linear conversations
 */
export function getShortTermContext(
  nodeId: string, 
  graphState: GraphState, 
  maxParents: number = 10
): ChatTurn[] {
  const parentNodes = getParentNodes(nodeId, graphState);
  
  // Sort by timestamp (most recent first) and limit
  const sortedParents = parentNodes
    .filter(node => node.timestamp)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, maxParents);

  const conversationHistory: ChatTurn[] = [];
  const addedNodeIds = new Set<string>();

  for (const node of sortedParents) {
    if (addedNodeIds.has(node.id)) continue;

    if (node.prompt) {
      console.log(`📝 Adding short-term context from node ${node.id}: "${node.prompt.substring(0, 50)}..."`);
      
      // Add the user's prompt as a 'user' turn
      conversationHistory.push({
        role: 'user',
        parts: [{ text: node.prompt }]
      });

      // If a response exists, add it as a 'model' turn
      if (node.response && node.state === NodeState.GENERATED) {
        console.log(`📝 Adding response from node ${node.id}: "${node.response.substring(0, 50)}..."`);
        conversationHistory.push({
          role: 'model',
          parts: [{ text: node.response }]
        });
      }
      
      addedNodeIds.add(node.id);
    }
  }

  console.log(`📊 Short-term context: ${conversationHistory.length} turns from ${addedNodeIds.size} parent nodes`);
  return conversationHistory;
}

/**
 * Long-term context: Vector-based propagation with weighted merge
 */
export async function getLongTermContext(
  nodeId: string,
  graphState: GraphState,
  topK: number = 5,
  scope: 'global' | 'ancestors' | 'ancestors_with_fallback' = 'ancestors_with_fallback'
): Promise<ChatTurn[]> {
  const currentNode = graphState.nodes.find(n => n.id === nodeId)?.data;
  if (!currentNode) {
    console.warn(`⚠️ Node ${nodeId} not found`);
    return [];
  }

  // Generate embedding for current node if not exists
  let queryEmbedding = currentNode.embedding;
  if (!queryEmbedding) {
    try {
      queryEmbedding = await generateEmbedding(`${currentNode.prompt}\n\n${currentNode.response}`.trim());
    } catch (error) {
      console.error(`Error generating embedding for node ${nodeId}:`, error);
      return getShortTermContext(nodeId, graphState, topK); // Fallback to short-term
    }
  }

  // Build ancestor ID set if needed
  const ancestorIdSet = new Set<string>();
  if (scope !== 'global') {
    const paths = findAncestorPaths(nodeId, graphState.edges);
    for (const p of paths) {
      for (const id of p) {
        if (id !== nodeId) ancestorIdSet.add(id);
      }
    }
  }

  // Search for similar nodes (gather extra for filtering)
  const rawSimilarNodes = await vectorDB.searchSimilar(queryEmbedding, Math.max(topK * 5, topK));

  let filtered = rawSimilarNodes;
  if (scope === 'ancestors' || scope === 'ancestors_with_fallback') {
    const inAncestors = rawSimilarNodes.filter(r => ancestorIdSet.has(r.nodeId));
    if (scope === 'ancestors') {
      filtered = inAncestors;
    } else {
      // ancestors_with_fallback: fill remaining from global (excluding ancestors and self)
      const remainingNeeded = Math.max(0, topK - inAncestors.length);
      const globalFill = rawSimilarNodes.filter(r => !ancestorIdSet.has(r.nodeId) && r.nodeId !== nodeId);
      filtered = [...inAncestors, ...globalFill.slice(0, remainingNeeded)];
    }
  }

  const similarNodes = filtered.slice(0, topK);

  console.log(`🔍 Long-term context (${scope}): candidates=${rawSimilarNodes.length}, selected=${similarNodes.length}`);

  const conversationHistory: ChatTurn[] = [];
  const addedNodeIds = new Set<string>();

  for (const { nodeData, similarity } of similarNodes) {
    if (addedNodeIds.has(nodeData.id)) continue;
    if (nodeData.id === nodeId) continue; // Skip current node

    console.log(`🎯 Similar node ${nodeData.id} (similarity: ${similarity.toFixed(3)}): "${nodeData.text.substring(0, 50)}..."`);

    if (nodeData.prompt) {
      // Add the user's prompt as a 'user' turn
      conversationHistory.push({
        role: 'user',
        parts: [{ text: nodeData.prompt }]
      });

      // If a response exists, add it as a 'model' turn
      if (nodeData.response && nodeData.state === NodeState.GENERATED) {
        conversationHistory.push({
          role: 'model',
          parts: [{ text: nodeData.response }]
        });
      }
      
      addedNodeIds.add(nodeData.id);
    }
  }

  console.log(`📊 Long-term context: ${conversationHistory.length} turns from ${addedNodeIds.size} similar nodes`);
  return conversationHistory;
}

/**
 * Weighted merge of parent embeddings for multi-parent nodes
 */
export function weightedMergeEmbeddings(
  parentNodes: NodeData[],
  weights: Record<string, number> = {}
): number[] | null {
  if (parentNodes.length === 0) return null;

  const validParents = parentNodes.filter(node => node.embedding && node.embedding.length > 0);
  if (validParents.length === 0) return null;

  // Normalize weights
  const totalWeight = validParents.reduce((sum, node) => sum + (weights[node.id] || 1), 0);
  const normalizedWeights = validParents.map(node => (weights[node.id] || 1) / totalWeight);

  // Weighted average of embeddings
  const dimension = validParents[0].embedding!.length;
  const mergedEmbedding = new Array(dimension).fill(0);

  for (let i = 0; i < validParents.length; i++) {
    const embedding = validParents[i].embedding!;
    const weight = normalizedWeights[i];
    
    for (let j = 0; j < dimension; j++) {
      mergedEmbedding[j] += embedding[j] * weight;
    }
  }

  // Normalize the result
  const magnitude = Math.sqrt(mergedEmbedding.reduce((sum, val) => sum + val * val, 0));
  if (magnitude > 0) {
    for (let i = 0; i < dimension; i++) {
      mergedEmbedding[i] /= magnitude;
    }
  }

  return mergedEmbedding;
}

/**
 * Main context function that chooses between short-term and long-term based on config
 */
export async function getContextForNode(
  nodeId: string,
  graphState: GraphState,
  config: ContextPropagationConfig = {
    mode: 'short',
    maxParents: 10,
    topK: 5,
    useWeights: true,
    includeTimestamps: true,
    scope: 'ancestors_with_fallback'
  }
): Promise<ChatTurn[]> {
  console.log(`🎯 Getting context for node ${nodeId} with mode: ${config.mode}`);

  if (config.mode === 'short') {
    return getShortTermContext(nodeId, graphState, config.maxParents);
  } else {
    return getLongTermContext(nodeId, graphState, config.topK, config.scope || 'ancestors_with_fallback');
  }
}

/**
 * Update node relationships (parents, children) based on edges
 */
export function updateNodeRelationships(graphState: GraphState): GraphState {
  const updatedNodes = graphState.nodes.map(node => {
    const incomingEdges = graphState.edges.filter(e => e.target === node.id);
    const outgoingEdges = graphState.edges.filter(e => e.source === node.id);
    
    const parents = incomingEdges.map(e => e.source);
    const children = outgoingEdges.map(e => e.target);
    
    // Create weight map from edges
    const weightMap: Record<string, number> = {};
    incomingEdges.forEach(edge => {
      weightMap[edge.source] = edge.weight || 1.0;
    });

    return {
      ...node,
      data: {
        ...node.data,
        parents,
        children,
        weightMap,
        timestamp: node.data.timestamp || new Date().toISOString()
      }
    };
  });

  return {
    ...graphState,
    nodes: updatedNodes
  };
}

/**
 * Legacy function for backward compatibility
 */
export function getContextForNodeLegacy(nodeId: string, graphState: GraphState): ChatTurn[] {
  return getShortTermContext(nodeId, graphState, 10);
}
