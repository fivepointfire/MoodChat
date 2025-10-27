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
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          className="nodrag nopan absolute"
        >
          <button
            onClick={onDelete}
            className="px-1.5 py-0.5 text-xs rounded-full bg-red-600/90 hover:bg-red-700 text-white shadow"
            aria-label="Delete edge"
          >
            ×
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
