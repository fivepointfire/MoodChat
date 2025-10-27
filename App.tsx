import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import ReactFlow, { useNodesState, useEdgesState, addEdge, Background, Controls, type Node, type Edge, type OnNodesChange, type OnEdgesChange, type OnConnect, type Connection } from 'reactflow';
import { generateResponseStream, saveGraph, loadGraph, listGraphs, deleteNodesApi, deleteEdgesApi } from './services/apiService';
import { CustomNode } from './components/CustomNode';
import { CustomEdge } from './components/CustomEdge';
import { CollaborationPanel } from './components/CollaborationPanel';
import { GraphOperationsPanel } from './components/GraphOperationsPanel';
import { useCollaboration } from './hooks/useCollaboration';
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
      parents: [],
      children: [],
      weightMap: {},
      timestamp: new Date().toISOString(),
      text: 'What is the core concept of quantum computing?',
    },
  },
];

const nodeTypes = {
  custom: CustomNode,
};

const edgeTypes = {
  custom: CustomEdge,
};

// Create a context to provide handlers to custom nodes without prop drilling
// which is complex with React Flow's node rendering.
export const CustomNodeContext = React.createContext<{
    handleGenerate: (nodeId: string, prompt: string) => Promise<void>;
    handleNodeUpdate: (nodeId: string, data: Partial<NodeData>) => void;
    setHoveredNodeId: React.Dispatch<React.SetStateAction<string | null>>;
    handleDeleteNode: (nodeId: string) => void;
    handleDeleteEdge: (edgeId: string) => void;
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
  const [currentGraphId, setCurrentGraphId] = useState<string | undefined>();
  const [collaborationRoomId, setCollaborationRoomId] = useState<string>('');
  const [collaborationEnabled, setCollaborationEnabled] = useState(false);
  const [contextMode, setContextMode] = useState<'short' | 'long'>('short');
  const [maxParents, setMaxParents] = useState<number>(10);
  const [topK, setTopK] = useState<number>(5);
  const [showGraphOperations, setShowGraphOperations] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | undefined>();
  
  // Use refs to always have access to latest state
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  
  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  // Check for room ID in URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('room');
    if (roomId) {
      setCollaborationRoomId(roomId);
      setCollaborationEnabled(true);
    }
  }, []);

  // Collaboration hook
  const { state: collabState, updateNodes: collabUpdateNodes, updateEdges: collabUpdateEdges } = useCollaboration({
    roomId: collaborationRoomId,
    onNodesChange: setNodes,
    onEdgesChange: setEdges,
    enabled: collaborationEnabled,
  });

  // Sync local changes to collaboration
  useEffect(() => {
    if (collaborationEnabled && collabUpdateNodes) {
      collabUpdateNodes(nodes);
    }
  }, [nodes, collaborationEnabled, collabUpdateNodes]);

  useEffect(() => {
    if (collaborationEnabled && collabUpdateEdges) {
      collabUpdateEdges(edges);
    }
  }, [edges, collaborationEnabled, collabUpdateEdges]);

  const onConnect: OnConnect = useCallback((params: Connection) => {
    // Allow multiple parents
    setEdges((eds) => addEdge({ ...params, type: 'custom', animated: true, style: { strokeWidth: 2 } }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
  }, []);

  const addNewNode = useCallback(() => {
    // Generate a cleaner ID: node_<timestamp>_<random>
    const newId = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const timestamp = new Date().toISOString();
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
            parents: [],
            children: [],
            weightMap: {},
            timestamp,
            text: '',
        },
    };
    setNodes((nds) => nds.concat(newNode));
  }, [setNodes]);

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

        // Update parents and children based on edges
        const incomingEdges = edges.filter(e => e.target === node.id);
        const outgoingEdges = edges.filter(e => e.source === node.id);
        const parents = incomingEdges.map(e => e.source);
        const children = outgoingEdges.map(e => e.target);
        
        // Create weight map from edges
        const weightMap: Record<string, number> = {};
        incomingEdges.forEach(edge => {
          weightMap[edge.source] = (edge as any).weight || 1.0;
        });

        if (node.data.contextPath !== finalPath || 
            JSON.stringify(node.data.parents) !== JSON.stringify(parents) ||
            JSON.stringify(node.data.children) !== JSON.stringify(children)) {
          hasChanged = true;
          return {
            ...node,
            data: {
              ...node.data,
              contextPath: finalPath,
              parents,
              children,
              weightMap,
            },
          };
        }
        return node;
      });

      return hasChanged ? newNodes : currentNodes;
    });
  }, [edges, setNodes]);

  const handleGenerate = useCallback(async (nodeId: string, prompt: string) => {
    // First update the node to loading state and capture the prompt
    let updatedNodes: Node<NodeData>[] = [];
    setNodes((nds) => {
      updatedNodes = nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, state: NodeState.LOADING, prompt, response: '' } } : n
      );
      return updatedNodes;
    });

    try {
      // Send current graph state to backend for context assembly
      // Use refs to get the absolutely latest edges (in case they just changed)
      const graphState = {
        id: currentGraphId,
        nodes: updatedNodes,
        edges: edgesRef.current,
      };

      console.log(`🎯 Frontend: Generating for node ${nodeId}`);
      console.log(`📊 Sending graph with ${graphState.nodes.length} nodes, ${graphState.edges.length} edges`);
      console.log(`🔗 Edges:`, graphState.edges);

      const stream = generateResponseStream([], prompt, nodeId, graphState, contextMode, maxParents, topK);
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
  }, [setNodes, currentGraphId]);

  const handleNodeUpdate = useCallback((nodeId: string, data: Partial<NodeData>) => {
      setNodes((nds) =>
          nds.map((n) => {
            if (n.id === nodeId) {
              const updatedData = { ...n.data, ...data };
              // Update text field when prompt or response changes
              if (data.prompt !== undefined || data.response !== undefined) {
                updatedData.text = `${updatedData.prompt}\n\n${updatedData.response}`.trim();
                updatedData.timestamp = new Date().toISOString();
              }
              return { ...n, data: updatedData };
            }
            return n;
          })
      );
  }, [setNodes]);

  const handleDeleteNode = useCallback(async (nodeId: string) => {
    try {
      const graphState = { id: currentGraphId, nodes: nodesRef.current, edges: edgesRef.current };
      const updated = await deleteNodesApi(graphState, [nodeId]);
      setNodes(updated.nodes);
      setEdges(updated.edges);
    } catch (e) {
      console.error('Delete node failed', e);
    }
  }, [currentGraphId, setNodes, setEdges]);

  const handleDeleteEdge = useCallback(async (edgeId: string) => {
    try {
      const graphState = { id: currentGraphId, nodes: nodesRef.current, edges: edgesRef.current };
      const updated = await deleteEdgesApi(graphState, [edgeId]);
      setNodes(updated.nodes);
      setEdges(updated.edges);
    } catch (e) {
      console.error('Delete edge failed', e);
    }
  }, [currentGraphId, setNodes, setEdges]);

  const handleSaveGraph = useCallback(async () => {
    try {
      const graphState = {
        id: currentGraphId,
        nodes,
        edges,
      };
      const id = await saveGraph(graphState);
      setCurrentGraphId(id);
      alert(`Graph saved successfully! ID: ${id}`);
    } catch (error) {
      console.error('Error saving graph:', error);
      alert('Failed to save graph');
    }
  }, [nodes, edges, currentGraphId]);

  const handleLoadGraph = useCallback(async () => {
    const id = prompt('Enter graph ID to load:');
    if (!id) return;

    try {
      const graphState = await loadGraph(id);
      setNodes(graphState.nodes);
      setEdges(graphState.edges);
      setCurrentGraphId(graphState.id);
      alert('Graph loaded successfully!');
    } catch (error) {
      console.error('Error loading graph:', error);
      alert('Failed to load graph');
    }
  }, [setNodes, setEdges]);

  const handleJoinRoom = useCallback((roomId: string) => {
    setCollaborationRoomId(roomId);
    setCollaborationEnabled(true);
    // Update URL without reload
    window.history.pushState({}, '', `?room=${roomId}`);
  }, []);

  const handleLeaveRoom = useCallback(() => {
    setCollaborationEnabled(false);
    setCollaborationRoomId('');
    // Remove room from URL
    window.history.pushState({}, '', window.location.pathname);
  }, []);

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
        type: 'custom',
        className: highlightedPath.edges.includes(e.id) ? 'highlighted-edge' : ''
    }));
  }, [edges, highlightedPath]);


  return (
    <div style={{ height: '100vh', width: '100vw', backgroundColor: '#1c1c1e' }}>
       <CollaborationPanel
         roomId={collaborationRoomId}
         connected={collabState.connected}
         users={collabState.users}
         onJoinRoom={handleJoinRoom}
         onLeaveRoom={handleLeaveRoom}
       />
       <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
         <div className="flex gap-2">
           <button
              onClick={handleSaveGraph}
              className="px-4 py-2 text-sm font-semibold text-white bg-green-600 rounded-full hover:bg-green-700 transition-colors focus:outline-none focus:ring-2 focus:ring-green-600"
              aria-label="Save graph"
            >
              Save
            </button>
            <button
              onClick={handleLoadGraph}
              className="px-4 py-2 text-sm font-semibold text-white bg-purple-600 rounded-full hover:bg-purple-700 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-600"
              aria-label="Load graph"
            >
              Load
            </button>
            <button
              onClick={addNewNode}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-full hover:bg-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600"
              aria-label="Add new thought node"
            >
              Add Thought
            </button>
            <button
              onClick={() => setShowGraphOperations(true)}
              className="px-4 py-2 text-sm font-semibold text-white bg-gray-600 rounded-full hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-600"
              aria-label="Graph operations"
            >
              Graph Ops
            </button>
         </div>
         
         {/* Context Mode Selector */}
         <div className="flex items-center gap-2 bg-gray-800/50 backdrop-blur-sm rounded-lg p-2">
           <span className="text-xs text-gray-300">Context:</span>
           <select
             value={contextMode}
             onChange={(e) => setContextMode(e.target.value as 'short' | 'long')}
             className="text-xs bg-gray-700 text-white rounded px-2 py-1 border border-gray-600"
           >
             <option value="short">Short-term (Direct)</option>
             <option value="long">Long-term (Vector)</option>
           </select>
           
           {contextMode === 'short' && (
             <div className="flex items-center gap-1">
               <span className="text-xs text-gray-300">Max Parents:</span>
               <input
                 type="number"
                 value={maxParents}
                 onChange={(e) => setMaxParents(parseInt(e.target.value) || 10)}
                 className="w-16 text-xs bg-gray-700 text-white rounded px-1 py-1 border border-gray-600"
                 min="1"
                 max="50"
               />
             </div>
           )}
           
           {contextMode === 'long' && (
             <div className="flex items-center gap-1">
               <span className="text-xs text-gray-300">Top K:</span>
               <input
                 type="number"
                 value={topK}
                 onChange={(e) => setTopK(parseInt(e.target.value) || 5)}
                 className="w-16 text-xs bg-gray-700 text-white rounded px-1 py-1 border border-gray-600"
                 min="1"
                 max="20"
               />
             </div>
           )}
         </div>
       </div>
      <CustomNodeContext.Provider value={{
          handleGenerate,
          handleNodeUpdate,
          setHoveredNodeId,
          handleDeleteNode,
          handleDeleteEdge,
       }}>
        <ReactFlow
          nodes={nodesWithHighlight}
          edges={edgesWithHighlight}
          onNodesChange={onNodesChange as OnNodesChange}
          onEdgesChange={onEdgesChange as OnEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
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

       {/* Graph Operations Panel */}
       {showGraphOperations && (
        <GraphOperationsPanel
          graphState={{
            id: currentGraphId,
            nodes,
            edges
          }}
          onGraphUpdate={(newGraphState) => {
            setNodes(newGraphState.nodes);
            setEdges(newGraphState.edges);
            setCurrentGraphId(newGraphState.id);
          }}
          selectedNodeId={selectedNodeId}
          onClose={() => setShowGraphOperations(false)}
        />
       )}
    </div>
  );
};

export default App;