import React, { useState, useCallback, useMemo, useEffect } from 'react';
import ReactFlow, { useNodesState, useEdgesState, addEdge, Background, Controls, type Node, type Edge, type OnNodesChange, type OnEdgesChange, type OnConnect, type Connection } from 'reactflow';
import { generateResponseStream } from './services/geminiService';
import { CustomNode } from './components/CustomNode';
import { NodeState, NodeData, type ChatTurn } from './types';

const initialNodes: Node<NodeData>[] = [
  {
    id: '1',
    type: 'custom',
    position: { x: window.innerWidth / 2 - 150, y: window.innerHeight / 2 - 100 },
    data: {
      id: '1',
      prompt: 'What is the core concept of quantum computing?',
      response: '',
      state: NodeState.EDITING,
      contextPath: '1',
    },
  },
];

const nodeTypes = {
  custom: CustomNode,
};

// Create a context to provide handlers to custom nodes without prop drilling
// which is complex with React Flow's node rendering.
export const CustomNodeContext = React.createContext<{
    handleGenerate: (nodeId: string, prompt: string) => Promise<void>;
    handleNodeUpdate: (nodeId: string, data: Partial<NodeData>) => void;
    setHoveredNodeId: React.Dispatch<React.SetStateAction<string | null>>;
} | null>(null);

// Helper function to find all ancestor paths for a given node.
// Returns paths from root nodes down to the target node (e.g., [['A', 'B', 'C']]).
const findAncestorPaths = (nodeId: string, edges: Edge[]): string[][] => {
    const paths: string[][] = [];

    function traverse(currId: string, path: string[]) {
        if (path.includes(currId)) { return; } // Cycle detection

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
};

const App: React.FC = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const onConnect: OnConnect = useCallback((params: Connection) => {
    // Allow multiple parents
    setEdges((eds) => addEdge({ ...params, animated: true, style: { strokeWidth: 2 } }, eds));
  }, [setEdges]);

  const addNewNode = useCallback(() => {
    const newId = (nodes.length + 1).toString() + Date.now().toString();
    const newNode: Node<NodeData> = {
        id: newId,
        type: 'custom',
        position: { 
            x: (window.innerWidth / 2 - 175) + (Math.random() - 0.5) * 150, 
            y: (window.innerHeight / 2 - 100) + (Math.random() - 0.5) * 150
        },
        data: {
            id: newId,
            prompt: '',
            response: '',
            state: NodeState.EDITING,
            contextPath: newId,
        },
    };
    setNodes((nds) => nds.concat(newNode));
  }, [nodes.length, setNodes]);

  const getContextForNode = useCallback((nodeId: string): { context: ChatTurn[]; path: string } => {
    const ancestorPaths = findAncestorPaths(nodeId, edges);

    const pathStrings = ancestorPaths.map(p => p.join(' → '));
    const contextPath = pathStrings.join('\n');

    const conversationHistory: ChatTurn[] = [];
    const addedNodeIds = new Set<string>(); // Use a Set to avoid duplicating context from multiple paths

    ancestorPaths.forEach(path => {
        // Ancestors are all nodes in the path except for the target node itself
        const ancestors = path.slice(0, -1);
        ancestors.forEach(id => {
            if (addedNodeIds.has(id)) return; // Already processed this node

            const node = nodes.find(n => n.id === id);
            if (node?.data.prompt) {
                // Add the user's prompt as a 'user' turn
                conversationHistory.push({
                    role: 'user',
                    parts: [{ text: node.data.prompt }]
                });

                // If a response exists, add it as a 'model' turn
                if (node.data.response && node.data.state === NodeState.GENERATED) {
                    conversationHistory.push({
                        role: 'model',
                        parts: [{ text: node.data.response }]
                    });
                }
                addedNodeIds.add(id);
            }
        });
    });
    
    return { context: conversationHistory, path: contextPath };
  }, [nodes, edges]);

  useEffect(() => {
    setNodes((currentNodes) => {
      let hasChanged = false;
      const newNodes = currentNodes.map((node) => {
        const ancestorPaths = findAncestorPaths(node.id, edges);
        // The path is [root, ..., target], which is the desired display order.
        const newPath = ancestorPaths.map(p => p.join(' → ')).join('\n');

        // If the node is a root, its path is just its own ID.
        const finalPath = newPath || node.id;

        if (node.data.contextPath !== finalPath) {
          hasChanged = true;
          return {
            ...node,
            data: {
              ...node.data,
              contextPath: finalPath,
            },
          };
        }
        return node;
      });

      return hasChanged ? newNodes : currentNodes;
    });
  }, [edges, setNodes]);

  const handleGenerate = useCallback(async (nodeId: string, prompt: string) => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, state: NodeState.LOADING, prompt, response: '' } } : n
      )
    );

    const { context } = getContextForNode(nodeId);

    try {
      const stream = generateResponseStream(context, prompt);
      for await (const chunk of stream) {
        setNodes((nds) =>
          nds.map((n) =>
            n.id === nodeId
              ? { ...n, data: { ...n.data, response: n.data.response + chunk } }
              : n
          )
        );
      }
    } catch (error) {
      console.error('Error generating response:', error);
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, response: 'An error occurred. Please check the console.' } }
            : n
        )
      );
    } finally {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, state: NodeState.GENERATED } } : n
        )
      );
    }
  }, [getContextForNode, setNodes]);

  const handleNodeUpdate = useCallback((nodeId: string, data: Partial<NodeData>) => {
      setNodes((nds) =>
          nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n))
      );
  }, [setNodes]);

  const highlightedPath = useMemo(() => {
    if (!hoveredNodeId) return { nodes: [], edges: [] };

    const nodeIds = new Set<string>();
    const edgeIds = new Set<string>();
    const queue: string[] = [hoveredNodeId];
    const visited = new Set<string>();

    while (queue.length > 0) {
        const currentId = queue.shift()!;
        if (visited.has(currentId)) continue;

        visited.add(currentId);
        nodeIds.add(currentId);

        const incomingEdges = edges.filter(e => e.target === currentId);
        for (const edge of incomingEdges) {
            edgeIds.add(edge.id);
            queue.push(edge.source);
        }
    }
    
    return { nodes: Array.from(nodeIds), edges: Array.from(edgeIds) };
  }, [hoveredNodeId, edges]);


  const nodesWithHighlight = useMemo(() => {
    return nodes.map(n => ({
        ...n,
        className: highlightedPath.nodes.includes(n.id) ? 'highlighted-node' : ''
    }));
  }, [nodes, highlightedPath]);

  const edgesWithHighlight = useMemo(() => {
    return edges.map(e => ({
        ...e,
        className: highlightedPath.edges.includes(e.id) ? 'highlighted-edge' : ''
    }));
  }, [edges, highlightedPath]);


  return (
    <div style={{ height: '100vh', width: '100vw', backgroundColor: '#1c1c1e' }}>
       <button
          onClick={addNewNode}
          className="absolute top-4 right-4 z-10 px-4 py-2 text-sm font-semibold text-white bg-brand rounded-full hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-base"
          aria-label="Add new thought node"
        >
          Add Thought
        </button>
      <CustomNodeContext.Provider value={{
          handleGenerate,
          handleNodeUpdate,
          setHoveredNodeId,
       }}>
        <ReactFlow
          nodes={nodesWithHighlight}
          edges={edgesWithHighlight}
          onNodesChange={onNodesChange as OnNodesChange}
          onEdgesChange={onEdgesChange as OnEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#636366" gap={16} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </CustomNodeContext.Provider>
       <div className="absolute bottom-4 left-4 text-muted text-xs p-2 bg-surface/50 backdrop-blur-sm rounded-lg">
          Click 'Add Thought' to create a new node. Drag from the bottom of a node to the top of another to create a connection.
       </div>
    </div>
  );
};

export default App;