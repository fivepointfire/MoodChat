import React, { useState, useContext, useEffect, useRef } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { NodeState, NodeData } from '../types';
import { CustomNodeContext } from '../App';

const EditIcon: React.FC<{className?: string}> = ({className}) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    <path d="m15 5 4 4" />
  </svg>
);

export const CustomNode: React.FC<NodeProps<NodeData>> = ({ id, data }) => {
  const context = useContext(CustomNodeContext);
  if (!context) return null; // Should not happen if used within App
  const { handleGenerate, handleNodeUpdate, setHoveredNodeId, handleDeleteNode } = context;

  const [prompt, setPrompt] = useState(data.prompt);
  const responseRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    // Auto-scroll to the bottom as content streams in
    if (data.state === NodeState.LOADING && responseRef.current) {
        responseRef.current.scrollTop = responseRef.current.scrollHeight;
    }
  }, [data.response, data.state]);

  const onGenerateClick = () => {
    if (prompt.trim()) {
      handleGenerate(id, prompt);
    }
  };

  const onEditClick = () => {
    handleNodeUpdate(id, { state: NodeState.EDITING });
  };
  
  const onDeleteClick = () => {
    if (confirm('Delete this node? This will also remove its edges.')) {
      handleDeleteNode(id);
    }
  };
  
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onGenerateClick();
    }
  };

  const renderContent = () => {
    switch (data.state) {
      case NodeState.LOADING:
        return (
          <>
            <div className="p-4 border-b border-white/10">
              <p className="text-text-secondary whitespace-pre-wrap">{data.prompt}</p>
            </div>
            <div ref={responseRef} className="p-4 text-text-primary prose prose-invert prose-sm max-w-none max-h-96 overflow-y-auto">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {data.response}
              </ReactMarkdown>
              <span className="inline-block w-2 h-4 bg-brand ml-1 animate-pulse-fast"></span>
            </div>
          </>
        );
      case NodeState.GENERATED:
        return (
          <>
            <div className="p-4 border-b border-white/10 relative group">
              <p className="text-text-secondary whitespace-pre-wrap">{data.prompt}</p>
              <div className="absolute top-2 right-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={onEditClick} className="p-1.5 rounded-full bg-overlay/50 text-muted hover:text-text-primary hover:bg-overlay" aria-label="Edit node">
                  <EditIcon className="w-4 h-4" />
                </button>
                <button onClick={onDeleteClick} className="p-1.5 rounded-full bg-gray-700/70 text-gray-200 border border-white/10 opacity-60 hover:opacity-100 hover:bg-gray-700/90" aria-label="Delete node">×</button>
              </div>
            </div>
            <div ref={responseRef} className="p-4 text-text-primary prose prose-invert prose-sm max-w-none max-h-96 overflow-y-auto markdown-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {data.response}
              </ReactMarkdown>
            </div>
          </>
        );
      case NodeState.EDITING:
      default:
        return (
          <div className="p-4 flex flex-col gap-3 relative">
            <button onClick={onDeleteClick} className="absolute top-2 right-2 p-1.5 rounded-full bg-gray-700/70 text-gray-200 border border-white/10 opacity-60 hover:opacity-100 hover:bg-gray-700/90" aria-label="Delete node">×</button>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter your prompt..."
              className="w-full bg-transparent text-text-primary placeholder-muted resize-none focus:outline-none text-base"
              rows={3}
              autoFocus
            />
            <button
              onClick={onGenerateClick}
              disabled={!prompt.trim()}
              className="self-end px-4 py-2 text-sm font-semibold text-white bg-brand rounded-full disabled:bg-muted disabled:cursor-not-allowed hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-surface"
            >
              Generate
            </button>
          </div>
        );
    }
  };

  return (
    <div 
      className="node-body w-[350px] bg-surface/80 backdrop-blur-xl rounded-2xl shadow-2xl shadow-black/30 ring-1 ring-white/10 transition-all duration-300 ease-in-out"
      onMouseEnter={() => setHoveredNodeId(id)}
      onMouseLeave={() => setHoveredNodeId(null)}
    >
      <Handle type="target" position={Position.Top} className="!w-4 !h-4" />
      <div className="flex flex-col">
        {renderContent()}
      </div>
      {data.contextPath && (
        <div className="px-4 py-1.5 border-t border-white/10 text-xs text-muted">
          <span className="font-mono whitespace-pre-wrap break-all">{data.contextPath}</span>
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="!w-4 !h-4" />
    </div>
  );
};
