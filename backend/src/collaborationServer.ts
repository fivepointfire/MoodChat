import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';

interface Room {
  state: {
    nodes: any[];
    edges: any[];
  };
  connections: Set<WebSocket>;
  lastActivity: number;
}

const rooms = new Map<string, Room>();
const ROOM_TIMEOUT = 1000 * 60 * 60; // 1 hour

// Cleanup inactive rooms
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    if (room.connections.size === 0 && now - room.lastActivity > ROOM_TIMEOUT) {
      console.log(`🧹 Cleaning up inactive room: ${roomId}`);
      rooms.delete(roomId);
    }
  }
}, 60000); // Check every minute

function getOrCreateRoom(roomId: string): Room {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      state: {
        nodes: [],
        edges: [],
      },
      connections: new Set(),
      lastActivity: Date.now(),
    };
    rooms.set(roomId, room);
    console.log(`🆕 Created new room: ${roomId}`);
  }
  return room;
}

export function setupCollaborationServer(server: Server) {
  const wss = new WebSocketServer({ 
    server,
    path: '/collaboration'
  });

  wss.on('connection', (ws: WebSocket, request) => {
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    const roomId = url.searchParams.get('room');

    if (!roomId) {
      ws.close(1008, 'Room ID required');
      return;
    }

    const room = getOrCreateRoom(roomId);
    room.connections.add(ws);
    room.lastActivity = Date.now();

    console.log(`👤 User joined room ${roomId} (${room.connections.size} users online)`);

    // Broadcast user count to all users in room
    const userCountMessage = JSON.stringify({
      type: 'user-count',
      count: room.connections.size,
    });
    room.connections.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(userCountMessage);
      }
    });

    // Handle incoming messages
    ws.on('message', (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString());
        room.lastActivity = Date.now();

        console.log(`📨 Received in room ${roomId}:`, data.type);

        switch (data.type) {
          case 'request-state':
            // Send current room state to the requester
            console.log(`📤 Sending state: ${room.state.nodes.length} nodes, ${room.state.edges.length} edges`);
            ws.send(
              JSON.stringify({
                type: 'full-state',
                nodes: room.state.nodes,
                edges: room.state.edges,
              })
            );
            break;

          case 'nodes-update':
            // Update room state and broadcast to others
            room.state.nodes = data.nodes;
            console.log(`📊 Updated nodes in room: ${data.nodes.length} nodes`);

            const nodesMessage = JSON.stringify({
              type: 'nodes-update',
              nodes: data.nodes,
            });

            room.connections.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                client.send(nodesMessage);
              }
            });
            break;

          case 'edges-update':
            // Update room state and broadcast to others
            room.state.edges = data.edges;
            console.log(`🔗 Updated edges in room: ${data.edges.length} edges`);

            const edgesMessage = JSON.stringify({
              type: 'edges-update',
              edges: data.edges,
            });

            room.connections.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                client.send(edgesMessage);
              }
            });
            break;
        }
      } catch (error) {
        console.error('Error handling message:', error);
      }
    });

    // Handle disconnection
    ws.on('close', () => {
      room.connections.delete(ws);
      room.lastActivity = Date.now();
      console.log(`👋 User left room ${roomId} (${room.connections.size} users online)`);

      // Broadcast updated user count
      const userCountMessage = JSON.stringify({
        type: 'user-count',
        count: room.connections.size,
      });
      room.connections.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(userCountMessage);
        }
      });
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });

  console.log('✅ Collaboration WebSocket server initialized on /collaboration');
}

export function getRoomStats() {
  const stats = Array.from(rooms.entries()).map(([roomId, room]) => ({
    roomId,
    users: room.connections.size,
    nodes: room.state.nodes.length,
    edges: room.state.edges.length,
    lastActivity: new Date(room.lastActivity).toISOString(),
  }));
  return stats;
}