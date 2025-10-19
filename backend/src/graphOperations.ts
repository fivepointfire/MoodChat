import { GraphState, Node, Edge, NodeData } from './types.js';
import { vectorDB } from './vectorDatabase.js';
import { updateNodeEmbedding } from './embeddingService.js';

/**
 * Graph operations service for rewiring, reparenting, and dynamic updates
 */

/**
 * Reparent a node to new parents
 */
export function reparentNode(
  graphState: GraphState,
  nodeId: string,
  newParentIds: string[],
  weights: Record<string, number> = {}
): GraphState {
  console.log(`🔄 Reparenting node ${nodeId} to parents: ${newParentIds.join(', ')}`);

  // Remove existing incoming edges for this node
  const filteredEdges = graphState.edges.filter(edge => edge.target !== nodeId);
  
  // Add new edges with weights
  const newEdges: Edge[] = newParentIds.map(parentId => ({
    id: `edge_${parentId}_${nodeId}_${Date.now()}`,
    source: parentId,
    target: nodeId,
    weight: weights[parentId] || 1.0,
    animated: true,
    style: { strokeWidth: 2 }
  }));

  const updatedEdges = [...filteredEdges, ...newEdges];

  // Update the target node's parent relationships
  const updatedNodes = graphState.nodes.map(node => {
    if (node.id === nodeId) {
      return {
        ...node,
        data: {
          ...node.data,
          parents: newParentIds,
          weightMap: weights
        }
      };
    }
    return node;
  });

  return {
    ...graphState,
    nodes: updatedNodes,
    edges: updatedEdges
  };
}

/**
 * Remove a node and all its connections
 */
export function removeNode(graphState: GraphState, nodeId: string): GraphState {
  console.log(`🗑️ Removing node ${nodeId}`);

  // Remove all edges connected to this node
  const filteredEdges = graphState.edges.filter(
    edge => edge.source !== nodeId && edge.target !== nodeId
  );

  // Remove the node
  const filteredNodes = graphState.nodes.filter(node => node.id !== nodeId);

  // Update vector database
  try {
    vectorDB.removeNode(nodeId);
  } catch (error) {
    console.error('Error removing node from vector database:', error);
  }

  return {
    ...graphState,
    nodes: filteredNodes,
    edges: filteredEdges
  };
}

/**
 * Merge two nodes (combine their content and connections)
 */
export async function mergeNodes(
  graphState: GraphState,
  sourceNodeId: string,
  targetNodeId: string
): Promise<GraphState> {
  console.log(`🔀 Merging node ${sourceNodeId} into ${targetNodeId}`);

  const sourceNode = graphState.nodes.find(n => n.id === sourceNodeId);
  const targetNode = graphState.nodes.find(n => n.id === targetNodeId);

  if (!sourceNode || !targetNode) {
    throw new Error('Source or target node not found');
  }

  // Combine the content
  const mergedPrompt = `${targetNode.data.prompt}\n\n---\n\n${sourceNode.data.prompt}`;
  const mergedResponse = `${targetNode.data.response}\n\n---\n\n${sourceNode.data.response}`;
  const mergedText = `${mergedPrompt}\n\n${mergedResponse}`.trim();

  // Get all edges connected to source node
  const sourceIncomingEdges = graphState.edges.filter(e => e.target === sourceNodeId);
  const sourceOutgoingEdges = graphState.edges.filter(e => e.source === sourceNodeId);

  // Redirect incoming edges to target node
  const redirectedIncomingEdges = sourceIncomingEdges.map(edge => ({
    ...edge,
    target: targetNodeId,
    id: `edge_${edge.source}_${targetNodeId}_${Date.now()}`
  }));

  // Redirect outgoing edges to target node
  const redirectedOutgoingEdges = sourceOutgoingEdges.map(edge => ({
    ...edge,
    source: targetNodeId,
    id: `edge_${targetNodeId}_${edge.target}_${Date.now()}`
  }));

  // Remove original edges and add redirected ones
  const filteredEdges = graphState.edges.filter(
    edge => edge.source !== sourceNodeId && edge.target !== sourceNodeId
  );

  const updatedEdges = [
    ...filteredEdges,
    ...redirectedIncomingEdges,
    ...redirectedOutgoingEdges
  ];

  // Update target node with merged content
  const updatedTargetNode: Node = {
    ...targetNode,
    data: {
      ...targetNode.data,
      prompt: mergedPrompt,
      response: mergedResponse,
      text: mergedText,
      timestamp: new Date().toISOString()
    }
  };

  // Update embedding for merged node
  try {
    const updatedNodeData = await updateNodeEmbedding(updatedTargetNode.data);
    updatedTargetNode.data = updatedNodeData;
  } catch (error) {
    console.error('Error updating embedding for merged node:', error);
  }

  // Remove source node
  const filteredNodes = graphState.nodes.filter(node => node.id !== sourceNodeId);
  const updatedNodes = filteredNodes.map(node => 
    node.id === targetNodeId ? updatedTargetNode : node
  );

  // Update vector database
  try {
    vectorDB.removeNode(sourceNodeId);
    vectorDB.addNode(updatedTargetNode.data);
  } catch (error) {
    console.error('Error updating vector database:', error);
  }

  return {
    ...graphState,
    nodes: updatedNodes,
    edges: updatedEdges
  };
}

/**
 * Split a node into multiple nodes
 */
export function splitNode(
  graphState: GraphState,
  nodeId: string,
  splitPoints: Array<{ prompt: string; response: string }>
): GraphState {
  console.log(`✂️ Splitting node ${nodeId} into ${splitPoints.length} parts`);

  const originalNode = graphState.nodes.find(n => n.id === nodeId);
  if (!originalNode) {
    throw new Error('Node not found');
  }

  // Get all edges connected to the original node
  const incomingEdges = graphState.edges.filter(e => e.target === nodeId);
  const outgoingEdges = graphState.edges.filter(e => e.source === nodeId);

  // Create new nodes
  const newNodes: Node[] = splitPoints.map((split, index) => {
    const newId = `${nodeId}_split_${index}`;
    const timestamp = new Date().toISOString();
    
    return {
      id: newId,
      type: originalNode.type,
      position: {
        x: originalNode.position.x + (index * 200),
        y: originalNode.position.y + (index * 100)
      },
      data: {
        id: newId,
        prompt: split.prompt,
        response: split.response,
        state: originalNode.data.state,
        contextPath: newId,
        parents: index === 0 ? originalNode.data.parents : [`${nodeId}_split_${index - 1}`],
        children: index === splitPoints.length - 1 ? originalNode.data.children : [`${nodeId}_split_${index + 1}`],
        weightMap: {},
        timestamp,
        text: `${split.prompt}\n\n${split.response}`.trim()
      }
    };
  });

  // Create edges between split nodes
  const splitEdges: Edge[] = [];
  for (let i = 0; i < newNodes.length - 1; i++) {
    splitEdges.push({
      id: `edge_${newNodes[i].id}_${newNodes[i + 1].id}`,
      source: newNodes[i].id,
      target: newNodes[i + 1].id,
      animated: true,
      style: { strokeWidth: 2 }
    });
  }

  // Redirect incoming edges to first split node
  const redirectedIncomingEdges = incomingEdges.map(edge => ({
    ...edge,
    target: newNodes[0].id,
    id: `edge_${edge.source}_${newNodes[0].id}_${Date.now()}`
  }));

  // Redirect outgoing edges from last split node
  const redirectedOutgoingEdges = outgoingEdges.map(edge => ({
    ...edge,
    source: newNodes[newNodes.length - 1].id,
    id: `edge_${newNodes[newNodes.length - 1].id}_${edge.target}_${Date.now()}`
  }));

  // Remove original node and edges
  const filteredNodes = graphState.nodes.filter(node => node.id !== nodeId);
  const filteredEdges = graphState.edges.filter(
    edge => edge.source !== nodeId && edge.target !== nodeId
  );

  const updatedNodes = [...filteredNodes, ...newNodes];
  const updatedEdges = [
    ...filteredEdges,
    ...splitEdges,
    ...redirectedIncomingEdges,
    ...redirectedOutgoingEdges
  ];

  // Update vector database
  try {
    vectorDB.removeNode(nodeId);
    newNodes.forEach(node => vectorDB.addNode(node.data));
  } catch (error) {
    console.error('Error updating vector database:', error);
  }

  return {
    ...graphState,
    nodes: updatedNodes,
    edges: updatedEdges
  };
}

/**
 * Update edge weights
 */
export function updateEdgeWeights(
  graphState: GraphState,
  edgeUpdates: Array<{ edgeId: string; weight: number }>
): GraphState {
  console.log(`⚖️ Updating edge weights for ${edgeUpdates.length} edges`);

  const updatedEdges = graphState.edges.map(edge => {
    const update = edgeUpdates.find(u => u.edgeId === edge.id);
    if (update) {
      return { ...edge, weight: update.weight };
    }
    return edge;
  });

  // Update node weight maps
  const updatedNodes = graphState.nodes.map(node => {
    const incomingEdges = updatedEdges.filter(e => e.target === node.id);
    const weightMap: Record<string, number> = {};
    
    incomingEdges.forEach(edge => {
      weightMap[edge.source] = edge.weight || 1.0;
    });

    return {
      ...node,
      data: {
        ...node.data,
        weightMap
      }
    };
  });

  return {
    ...graphState,
    nodes: updatedNodes,
    edges: updatedEdges
  };
}

/**
 * Recompute all embeddings in the graph
 */
export async function recomputeAllEmbeddings(graphState: GraphState): Promise<GraphState> {
  console.log(`🔄 Recomputing embeddings for ${graphState.nodes.length} nodes`);

  const updatedNodes = await Promise.all(
    graphState.nodes.map(async (node) => {
      try {
        const updatedData = await updateNodeEmbedding(node.data);
        return { ...node, data: updatedData };
      } catch (error) {
        console.error(`Error updating embedding for node ${node.id}:`, error);
        return node;
      }
    })
  );

  // Update vector database
  try {
    const nodeDataList = updatedNodes.map(node => node.data);
    vectorDB.initialize(nodeDataList);
  } catch (error) {
    console.error('Error updating vector database:', error);
  }

  return {
    ...graphState,
    nodes: updatedNodes
  };
}

/**
 * Find cycles in the graph
 */
export function findCycles(graphState: GraphState): string[][] {
  const visited = new Set<string>();
  const recStack = new Set<string>();
  const cycles: string[][] = [];

  function dfs(nodeId: string, path: string[]): void {
    if (recStack.has(nodeId)) {
      // Found a cycle
      const cycleStart = path.indexOf(nodeId);
      cycles.push(path.slice(cycleStart).concat([nodeId]));
      return;
    }

    if (visited.has(nodeId)) {
      return;
    }

    visited.add(nodeId);
    recStack.add(nodeId);

    const outgoingEdges = graphState.edges.filter(e => e.source === nodeId);
    for (const edge of outgoingEdges) {
      dfs(edge.target, [...path, nodeId]);
    }

    recStack.delete(nodeId);
  }

  for (const node of graphState.nodes) {
    if (!visited.has(node.id)) {
      dfs(node.id, []);
    }
  }

  return cycles;
}

/**
 * Break cycles by removing the least important edge in each cycle
 */
export function breakCycles(graphState: GraphState): GraphState {
  const cycles = findCycles(graphState);
  
  if (cycles.length === 0) {
    console.log('✅ No cycles found in graph');
    return graphState;
  }

  console.log(`🔄 Found ${cycles.length} cycles, breaking them`);

  const edgesToRemove = new Set<string>();

  for (const cycle of cycles) {
    // Find the edge with the lowest weight in this cycle
    let minWeight = Infinity;
    let edgeToRemove = '';

    for (let i = 0; i < cycle.length - 1; i++) {
      const edge = graphState.edges.find(
        e => e.source === cycle[i] && e.target === cycle[i + 1]
      );
      
      if (edge && (edge.weight || 1.0) < minWeight) {
        minWeight = edge.weight || 1.0;
        edgeToRemove = edge.id;
      }
    }

    if (edgeToRemove) {
      edgesToRemove.add(edgeToRemove);
    }
  }

  const filteredEdges = graphState.edges.filter(edge => !edgesToRemove.has(edge.id));

  return {
    ...graphState,
    edges: filteredEdges
  };
}

/**
 * Delete specific edges by ID
 */
export function deleteEdges(graphState: GraphState, edgeIds: string[]): GraphState {
  const idSet = new Set(edgeIds);
  const filteredEdges = graphState.edges.filter(e => !idSet.has(e.id));

  // Recompute each node's weightMap based on remaining incoming edges
  const updatedNodes = graphState.nodes.map(node => {
    const incoming = filteredEdges.filter(e => e.target === node.id);
    const weightMap: Record<string, number> = {};
    incoming.forEach(e => { weightMap[e.source] = e.weight || 1.0; });
    return { ...node, data: { ...node.data, weightMap } };
  });

  return { ...graphState, nodes: updatedNodes, edges: filteredEdges };
}

/**
 * Delete multiple nodes (and their incident edges)
 */
export function deleteNodes(graphState: GraphState, nodeIds: string[]): GraphState {
  let state = graphState;
  for (const id of nodeIds) {
    state = removeNode(state, id);
  }
  return state;
}