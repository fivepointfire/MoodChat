import { useEffect, useRef, useCallback, useState } from 'react';
import * as Y from 'yjs';
import type { Node, Edge } from 'reactflow';
import type { NodeData } from '../types';

interface CollaborationState {
  connected: boolean;
  users: number;
  roomId: string;
}

interface UseCollaborationProps {
  roomId: string;
  onNodesChange: (nodes: Node<NodeData>[]) => void;
  onEdgesChange: (edges: Edge[]) => void;
  enabled: boolean;
}

export function useCollaboration({
  roomId,
  onNodesChange,
  onEdgesChange,
  enabled,
}: UseCollaborationProps) {
  const [state, setState] = useState<CollaborationState>({
    connected: false,
    users: 0,
    roomId,
  });

  const ydocRef = useRef<Y.Doc | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const nodesMapRef = useRef<Y.Map<any> | null>(null);
  const edgesArrayRef = useRef<Y.Array<any> | null>(null);
  const isLocalUpdateRef = useRef(false);

  const connect = useCallback(() => {
    if (!enabled || wsRef.current) return;

    console.log(`🔗 Connecting to collaboration room: ${roomId}`);

    // Create Y.Doc
    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    // Get shared types
    const nodesMap = ydoc.getMap('nodes');
    const edgesArray = ydoc.getArray('edges');
    nodesMapRef.current = nodesMap;
    edgesArrayRef.current = edgesArray;

    // Connect WebSocket
    const wsUrl = `ws://localhost:3001/collaboration?room=${roomId}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('✅ Connected to collaboration server');
      setState((s) => ({ ...s, connected: true }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        switch (message.type) {
          case 'sync':
            // Apply remote update
            const update = new Uint8Array(message.data);
            Y.applyUpdate(ydoc, update);
            break;

          case 'awareness':
            // Handle user presence updates
            setState((s) => ({ ...s, users: message.users || s.users }));
            break;

          case 'user-left':
            setState((s) => ({ ...s, users: Math.max(0, s.users - 1) }));
            break;
        }
      } catch (error) {
        console.error('Error handling collaboration message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('🔌 Disconnected from collaboration server');
      setState((s) => ({ ...s, connected: false }));
    };

    // Listen for local Y.Doc changes and sync to React state
    const handleNodesChange = () => {
      if (isLocalUpdateRef.current) return;

      const nodes = Array.from(nodesMap.values()).map((nodeData: any) => ({
        id: nodeData.id,
        type: nodeData.type,
        position: nodeData.position,
        data: nodeData.data,
      }));

      onNodesChange(nodes);
    };

    const handleEdgesChange = () => {
      if (isLocalUpdateRef.current) return;

      const edges = edgesArray.toArray().map((edgeData: any) => ({
        id: edgeData.id,
        source: edgeData.source,
        target: edgeData.target,
        animated: edgeData.animated,
        style: edgeData.style,
      }));

      onEdgesChange(edges);
    };

    nodesMap.observe(handleNodesChange);
    edgesArray.observe(handleEdgesChange);

    // Send Y.Doc updates to server
    ydoc.on('update', (update: Uint8Array) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'sync',
            data: Array.from(update),
          })
        );
      }
    });

    return () => {
      ws.close();
      ydoc.destroy();
    };
  }, [enabled, roomId, onNodesChange, onEdgesChange]);

  const updateNodes = useCallback((nodes: Node<NodeData>[]) => {
    if (!nodesMapRef.current) return;

    isLocalUpdateRef.current = true;

    // Update Y.Map with new nodes
    nodes.forEach((node) => {
      nodesMapRef.current!.set(node.id, {
        id: node.id,
        type: node.type,
        position: node.position,
        data: node.data,
      });
    });

    // Remove deleted nodes
    const nodeIds = new Set(nodes.map((n) => n.id));
    Array.from(nodesMapRef.current.keys()).forEach((id) => {
      if (!nodeIds.has(id)) {
        nodesMapRef.current!.delete(id);
      }
    });

    setTimeout(() => {
      isLocalUpdateRef.current = false;
    }, 0);
  }, []);

  const updateEdges = useCallback((edges: Edge[]) => {
    if (!edgesArrayRef.current) return;

    isLocalUpdateRef.current = true;

    // Clear and set new edges
    const edgesArray = edgesArrayRef.current;
    edgesArray.delete(0, edgesArray.length);
    edges.forEach((edge) => {
      edgesArray.push([
        {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          animated: edge.animated,
          style: edge.style,
        },
      ]);
    });

    setTimeout(() => {
      isLocalUpdateRef.current = false;
    }, 0);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const cleanup = connect();
    return cleanup;
  }, [connect, enabled]);

  return {
    state,
    updateNodes,
    updateEdges,
  };
}
