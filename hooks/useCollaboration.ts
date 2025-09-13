import { useEffect, useRef, useCallback, useState } from 'react';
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
    users: 1,
    roomId,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdateRef = useRef(false);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  const connect = useCallback(() => {
    if (!enabled || wsRef.current) return;

    console.log(`🔗 Connecting to collaboration room: ${roomId}`);

    // Connect WebSocket
    const wsUrl = `ws://localhost:3001/collaboration?room=${roomId}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('✅ Connected to collaboration server');
      setState((s) => ({ ...s, connected: true }));
      
      // Request current state
      ws.send(JSON.stringify({ type: 'request-state' }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        console.log('📨 Received message:', message.type);

        switch (message.type) {
          case 'full-state':
            // Receive full state from server
            isRemoteUpdateRef.current = true;
            if (message.nodes) {
              console.log(`📊 Received ${message.nodes.length} nodes`);
              onNodesChange(message.nodes);
            }
            if (message.edges) {
              console.log(`🔗 Received ${message.edges.length} edges`);
              onEdgesChange(message.edges);
            }
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 100);
            break;

          case 'nodes-update':
            // Receive node updates
            isRemoteUpdateRef.current = true;
            console.log(`📊 Node update received`);
            onNodesChange(message.nodes);
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 100);
            break;

          case 'edges-update':
            // Receive edge updates
            isRemoteUpdateRef.current = true;
            console.log(`🔗 Edge update received`);
            onEdgesChange(message.edges);
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 100);
            break;

          case 'user-count':
            setState((s) => ({ ...s, users: message.count }));
            console.log(`👥 Users in room: ${message.count}`);
            break;
        }
      } catch (error) {
        console.error('Error handling collaboration message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('🔌 Disconnected from collaboration server');
      setState((s) => ({ ...s, connected: false }));
      wsRef.current = null;
      
      // Auto-reconnect after 3 seconds
      if (enabled) {
        console.log('🔄 Reconnecting in 3 seconds...');
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 3000);
      }
    };

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      ws.close();
      wsRef.current = null;
    };
  }, [enabled, roomId, onNodesChange, onEdgesChange]);

  const updateNodes = useCallback((nodes: Node<NodeData>[]) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || isRemoteUpdateRef.current) return;

    console.log(`📤 Sending nodes update (${nodes.length} nodes)`);
    ws.send(
      JSON.stringify({
        type: 'nodes-update',
        nodes: nodes,
      })
    );
  }, []);

  const updateEdges = useCallback((edges: Edge[]) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || isRemoteUpdateRef.current) return;

    console.log(`📤 Sending edges update (${edges.length} edges)`);
    ws.send(
      JSON.stringify({
        type: 'edges-update',
        edges: edges,
      })
    );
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
