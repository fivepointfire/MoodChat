import React, { useState } from 'react';

interface CollaborationPanelProps {
  roomId: string;
  connected: boolean;
  users: number;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
}

export const CollaborationPanel: React.FC<CollaborationPanelProps> = ({
  roomId,
  connected,
  users,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const [inputRoomId, setInputRoomId] = useState('');
  const [showPanel, setShowPanel] = useState(false);

  const generateRoomId = () => {
    return Math.random().toString(36).substring(2, 10);
  };

  const handleCreateRoom = () => {
    const newRoomId = generateRoomId();
    setInputRoomId(newRoomId);
    onJoinRoom(newRoomId);
  };

  const handleJoinRoom = () => {
    if (inputRoomId.trim()) {
      onJoinRoom(inputRoomId.trim());
    }
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}?room=${roomId}`;
    navigator.clipboard.writeText(link);
    alert('Link copied to clipboard!');
  };

  return (
    <>
      {/* Toggle Button */}
      <button
        onClick={() => setShowPanel(!showPanel)}
        className={`fixed top-4 left-4 z-20 px-4 py-2 text-sm font-semibold rounded-full transition-colors focus:outline-none ${
          connected
            ? 'bg-green-600 hover:bg-green-700 text-white'
            : 'bg-purple-600 hover:bg-purple-700 text-white'
        }`}
        title={connected ? `Connected: ${users} user${users !== 1 ? 's' : ''}` : 'Start Collaboration'}
      >
        {connected ? (
          <>
            <span className="inline-block w-2 h-2 bg-white rounded-full mr-2 animate-pulse"></span>
            {users} {users === 1 ? 'User' : 'Users'}
          </>
        ) : (
          '👥 Collaborate'
        )}
      </button>

      {/* Collaboration Panel */}
      {showPanel && (
        <div className="fixed top-20 left-4 z-20 w-80 bg-surface/95 backdrop-blur-xl rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/10 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Collaboration</h3>
            <button
              onClick={() => setShowPanel(false)}
              className="text-muted hover:text-text-primary"
            >
              ✕
            </button>
          </div>

          {!connected ? (
            // Join/Create Room UI
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Join existing room:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputRoomId}
                    onChange={(e) => setInputRoomId(e.target.value)}
                    placeholder="Enter room ID"
                    className="flex-1 px-3 py-2 bg-overlay text-text-primary placeholder-muted rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                    onKeyPress={(e) => e.key === 'Enter' && handleJoinRoom()}
                  />
                  <button
                    onClick={handleJoinRoom}
                    disabled={!inputRoomId.trim()}
                    className="px-4 py-2 bg-brand text-white rounded-lg hover:bg-blue-600 disabled:bg-muted disabled:cursor-not-allowed transition-colors"
                  >
                    Join
                  </button>
                </div>
              </div>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/10"></div>
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2 bg-surface text-muted">OR</span>
                </div>
              </div>

              <button
                onClick={handleCreateRoom}
                className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-semibold"
              >
                Create New Room
              </button>
            </div>
          ) : (
            // Active Room UI
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Room ID:
                </label>
                <div className="flex items-center gap-2 px-3 py-2 bg-overlay rounded-lg">
                  <code className="flex-1 text-brand font-mono text-sm">{roomId}</code>
                  <button
                    onClick={handleCopyLink}
                    className="text-muted hover:text-text-primary"
                    title="Copy shareable link"
                  >
                    📋
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-3 py-2 bg-overlay rounded-lg">
                <span className="text-text-secondary text-sm">Active users:</span>
                <span className="text-text-primary font-semibold">{users}</span>
              </div>

              <div className="p-3 bg-green-600/10 border border-green-600/30 rounded-lg">
                <p className="text-sm text-text-secondary">
                  ✅ Connected! Share the link above to invite collaborators.
                </p>
              </div>

              <button
                onClick={onLeaveRoom}
                className="w-full px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold"
              >
                Leave Room
              </button>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-white/10">
            <p className="text-xs text-muted">
              💡 All changes are synced in real-time with collaborators
            </p>
          </div>
        </div>
      )}
    </>
  );
};
