# Real-Time Collaboration Guide

## 🌟 Features

Your Mood Chat Graph Brainstorm app now supports **real-time multi-user collaboration**!

- ✅ **Live Sync** - All changes sync instantly across all users
- ✅ **Shareable Links** - Generate and share room links
- ✅ **Room Management** - Create or join existing rooms
- ✅ **User Presence** - See how many users are online
- ✅ **Persistent Rooms** - Rooms stay active for 1 hour after last user leaves
- ✅ **Conflict-Free** - Uses CRDT (Yjs) for automatic conflict resolution

---

## 🚀 How to Use

### **Step 1: Start Collaboration**

Click the **"👥 Collaborate"** button in the top-left corner.

### **Step 2: Choose an Option**

#### **Option A: Create a New Room**
1. Click **"Create New Room"**
2. A random room ID will be generated
3. Click **"Copy Link"** (📋 button) to share with collaborators

#### **Option B: Join an Existing Room**
1. Enter the room ID in the input field
2. Click **"Join"**
3. You'll see the room's current state

### **Step 3: Share the Link**

When you're in a room:
1. Click the **📋 (copy)** button next to the Room ID
2. Share the link with collaborators
3. They can open the link and join automatically!

Example link: `http://localhost:3000?room=abc123xyz`

### **Step 4: Collaborate!**

- **Add nodes** - Everyone sees new nodes instantly
- **Edit prompts** - Changes sync in real-time
- **Generate AI responses** - Results visible to all
- **Connect nodes** - Edges sync immediately
- **Move nodes** - Positions update for everyone

### **Step 5: Leave Room**

Click **"Leave Room"** to disconnect and work solo again.

---

## 🔧 Technical Architecture

```
┌─────────────┐     WebSocket      ┌──────────────┐     WebSocket     ┌─────────────┐
│   User A    │◄──────────────────►│    Server    │◄─────────────────►│   User B    │
│  (Browser)  │                     │  (Node.js)   │                    │  (Browser)  │
└─────────────┘                     └──────────────┘                    └─────────────┘
      │                                     │                                  │
      │                                     │                                  │
  Yjs CRDT ─────────────────── Syncs via Y.Doc ──────────────────── Yjs CRDT
```

### **Components:**

1. **Frontend (Yjs)**
   - `useCollaboration` hook manages WebSocket connection
   - Yjs Y.Doc syncs nodes and edges
   - Automatic conflict resolution

2. **Backend (WebSocket Server)**
   - `collaborationServer.ts` handles room management
   - Broadcasts updates to all room members
   - Auto-cleanup of inactive rooms

3. **State Management**
   - React Flow state syncs with Yjs shared types
   - Bidirectional sync: React ↔ Yjs ↔ WebSocket

---

## 🎯 Use Cases

### **1. Team Brainstorming**
Multiple team members explore different ideas simultaneously

### **2. Teaching/Workshops**
Instructor demonstrates while students follow along in real-time

### **3. Pair Programming**
Two developers design system architecture together

### **4. Remote Meetings**
Visual collaboration during video calls

---

## 📊 Room Management

### **Room IDs**
- Auto-generated as random 8-character strings
- Example: `abc123xyz`
- URL-safe and easy to share

### **Room Lifecycle**
1. **Created** - First user joins and creates room
2. **Active** - Users collaborate, room state persists
3. **Inactive** - Last user leaves, 1-hour countdown starts
4. **Cleaned** - Room deleted after 1 hour of inactivity

### **Room Stats API**
```bash
GET http://localhost:3001/api/collaboration/stats
```

Returns:
```json
[
  {
    "roomId": "abc123xyz",
    "users": 3,
    "lastActivity": "2025-09-30T10:30:00.000Z"
  }
]
```

---

## 🔍 How It Works

### **1. WebSocket Connection**

When you join a room:
```typescript
ws://localhost:3001/collaboration?room=abc123xyz
```

### **2. Yjs Document Sync**

```javascript
// Shared data structure
Y.Doc {
  nodes: Y.Map<Node>      // All nodes in the graph
  edges: Y.Array<Edge>    // All edges/connections
}
```

### **3. Message Types**

#### **sync**
```json
{
  "type": "sync",
  "data": [/* Y.Doc update as byte array */]
}
```

#### **awareness**
```json
{
  "type": "awareness",
  "users": 3
}
```

#### **user-left**
```json
{
  "type": "user-left"
}
```

---

## 🛠️ Development

### **Backend Configuration**

No additional config needed! The WebSocket server runs on the same port as the HTTP server.

**Port:** `3001` (same as API)
**Path:** `/collaboration`

### **Frontend Configuration**

The WebSocket URL is automatically determined:
```typescript
const wsUrl = `ws://localhost:3001/collaboration?room=${roomId}`;
```

For production, update to use your domain:
```typescript
const wsUrl = `wss://yourdomain.com/collaboration?room=${roomId}`;
```

---

## 🐛 Troubleshooting

### **Can't connect to room**
✅ Make sure backend server is running
✅ Check browser console for WebSocket errors
✅ Verify room ID is correct

### **Changes not syncing**
✅ Check "Connected" status in collaboration panel
✅ Refresh the page and rejoin
✅ Check backend logs for errors

### **Multiple users not showing**
✅ User count updates when users join/leave
✅ May take a few seconds to sync

### **Backend Logs:**
```bash
cd backend
npm run dev
```

Look for:
```
✅ Collaboration WebSocket server initialized on /collaboration
🆕 Created new room: abc123xyz
👤 User joined room abc123xyz (2 users online)
```

---

## 🔐 Security Considerations

### **Current Implementation**
- No authentication - anyone with link can join
- No room passwords
- No user identification
- Suitable for trusted teams and demos

### **For Production** (Recommended Additions)
1. **Add Authentication**
   - Require user login before joining
   - Verify JWT tokens on WebSocket connection

2. **Room Permissions**
   - Room owners
   - Read-only vs edit permissions
   - Invite-only rooms

3. **Rate Limiting**
   - Limit messages per user
   - Prevent spam/abuse

4. **Encryption**
   - Use WSS (WebSocket Secure) in production
   - End-to-end encryption for sensitive data

---

## 📈 Performance

### **Scalability**
- Current: In-memory room storage
- Handles: ~100 concurrent users per room
- Rooms: Unlimited (limited by memory)

### **Optimizations**
- Yjs uses efficient CRDT algorithms
- Only sends delta updates (not full state)
- Automatic deduplication
- Binary encoding for minimal bandwidth

### **Production Scaling**
For large-scale deployment:
1. Use Redis for room state storage
2. Implement horizontal scaling with sticky sessions
3. Add CDN for static assets
4. Use managed WebSocket service (e.g., Pusher, Ably)

---

## 🎨 UI Features

### **Collaboration Button**
- **Gray**: Not connected
- **Green + Pulsing**: Connected with user count
- Shows live user count: "3 Users"

### **Collaboration Panel**
- **Room ID**: 8-character unique ID
- **Copy Button**: One-click link sharing
- **User Count**: Live participant counter
- **Leave Button**: Disconnect from room

---

## 🧪 Testing Collaboration

### **Test with Multiple Browser Windows:**

1. **Start backend:**
   ```bash
   cd backend
   npm run dev
   ```

2. **Start frontend:**
   ```bash
   npm run dev
   ```

3. **Open first browser:**
   - Go to `http://localhost:3000`
   - Click "👥 Collaborate"
   - Click "Create New Room"
   - Note the room ID (e.g., `abc123xyz`)

4. **Open second browser window:**
   - Go to `http://localhost:3000?room=abc123xyz`
   - Should auto-join the room
   - See "2 Users" in collaboration button

5. **Test real-time sync:**
   - Add a node in Window 1 → appears in Window 2
   - Generate AI response in Window 2 → streams in Window 1
   - Connect nodes in Window 1 → edges appear in Window 2

---

## 💡 Tips & Tricks

### **Instant Join Links**
Share links with `?room=` parameter for instant joining:
```
http://localhost:3000?room=abc123xyz
```

### **Private Rooms**
Use hard-to-guess room IDs for privacy (auto-generated are secure)

### **Persistent Work**
Save your graph before leaving:
1. Click "Save" button
2. Note the graph ID
3. Load it later with "Load" button

### **Room Management**
Check active rooms via API:
```bash
curl http://localhost:3001/api/collaboration/stats
```

---

## 🚀 Next Steps

Potential enhancements:
- [ ] User cursors (see where others are clicking)
- [ ] User avatars/names
- [ ] Chat feature
- [ ] Version history
- [ ] Undo/redo sync
- [ ] Presence indicators on nodes
- [ ] Role-based permissions
- [ ] Room passwords
- [ ] Persistent room storage (database)

---

## 📚 Resources

- **Yjs Documentation**: https://docs.yjs.dev/
- **WebSocket API**: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
- **CRDT Explained**: https://crdt.tech/

---

**Happy Collaborating! 🎉**

Your team can now brainstorm together in real-time, no matter where they are!
