import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import { Server } from 'http';

interface Room {
  doc: Y.Doc;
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
    const doc = new Y.Doc();
    room = {
      doc,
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

    // Send current document state to new connection
    const stateVector = Y.encodeStateAsUpdate(room.doc);
    ws.send(
      JSON.stringify({
        type: 'sync',
        data: Array.from(stateVector),
      })
    );

    // Handle incoming messages
    ws.on('message', (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString());
        room.lastActivity = Date.now();

        switch (data.type) {
          case 'sync':
            // Apply update to room's Y.Doc
            const update = new Uint8Array(data.data);
            Y.applyUpdate(room.doc, update);

            // Broadcast to all other connections in the room
            const updateMessage = JSON.stringify({
              type: 'sync',
              data: data.data,
            });

            room.connections.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                client.send(updateMessage);
              }
            });
            break;

          case 'awareness':
            // Broadcast awareness updates (cursor positions, user info, etc.)
            const awarenessMessage = JSON.stringify(data);
            room.connections.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                client.send(awarenessMessage);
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

      // Broadcast user left to remaining connections
      const leftMessage = JSON.stringify({
        type: 'user-left',
      });
      room.connections.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(leftMessage);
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
    lastActivity: new Date(room.lastActivity).toISOString(),
  }));
  return stats;
}
