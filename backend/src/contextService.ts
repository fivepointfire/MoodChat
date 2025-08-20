import { GraphState, ChatTurn, NodeState, Edge } from './types.js';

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
 * Build conversation context for a given node based on its ancestors.
 */
export function getContextForNode(nodeId: string, graphState: GraphState): ChatTurn[] {
  const ancestorPaths = findAncestorPaths(nodeId, graphState.edges);
  
  console.log(`  📍 Finding context for node: ${nodeId}`);
  console.log(`  🗺️  Ancestor paths found: ${ancestorPaths.length}`);
  ancestorPaths.forEach((path, i) => {
    console.log(`     Path ${i + 1}: ${path.join(' → ')}`);
  });
  
  const conversationHistory: ChatTurn[] = [];
  const addedNodeIds = new Set<string>();

  ancestorPaths.forEach(path => {
    // Ancestors are all nodes in the path except for the target node itself
    const ancestors = path.slice(0, -1);
    
    ancestors.forEach(id => {
      if (addedNodeIds.has(id)) return; // Already processed this node

      const node = graphState.nodes.find(n => n.id === id);
      if (node?.data.prompt) {
        console.log(`     ✅ Adding context from node ${id}: prompt="${node.data.prompt.substring(0, 50)}..."`);
        
        // Add the user's prompt as a 'user' turn
        conversationHistory.push({
          role: 'user',
          parts: [{ text: node.data.prompt }]
        });

        // If a response exists, add it as a 'model' turn
        if (node.data.response && node.data.state === NodeState.GENERATED) {
          console.log(`     ✅ Adding response from node ${id}: "${node.data.response.substring(0, 50)}..."`);
          conversationHistory.push({
            role: 'model',
            parts: [{ text: node.data.response }]
          });
        } else {
          console.log(`     ⚠️  Node ${id} has no response or not GENERATED (state: ${node.data.state})`);
        }
        addedNodeIds.add(id);
      } else {
        console.log(`     ❌ Node ${id} not found or has no prompt`);
      }
    });
  });

  console.log(`  ✨ Total context turns: ${conversationHistory.length}`);
  return conversationHistory;
}
