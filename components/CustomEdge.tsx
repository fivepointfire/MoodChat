import React, { useContext } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from 'reactflow';
import { CustomNodeContext } from '../App';

export const CustomEdge: React.FC<EdgeProps> = (props) => {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style } = props;
  const context = useContext(CustomNodeContext);
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });

  const onDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!context) return;
    if (confirm('Delete this edge?')) {
      context.handleDeleteEdge(id);
    }
  };

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <div
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: 'all' }}
          className="nodrag nopan absolute"
        >
          <button
            onClick={onDelete}
            className="px-1 py-0.5 text-[10px] rounded-full bg-gray-700/70 text-gray-200 border border-white/10 opacity-60 hover:opacity-100 hover:bg-gray-700/90 shadow-sm"
            aria-label="Delete edge"
          >
            ×
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
