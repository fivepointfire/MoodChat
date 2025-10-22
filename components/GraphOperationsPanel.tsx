import React, { useState } from 'react';
import { GraphState } from '../services/apiService';
import { 
  reparentNode, 
  removeNode, 
  mergeNodes, 
  splitNode, 
  updateEdgeWeights, 
  recomputeAllEmbeddings, 
  findCycles, 
  breakCycles,
  deleteEdgesApi,
  deleteNodesApi 
} from '../services/apiService';

interface GraphOperationsPanelProps {
  graphState: GraphState;
  onGraphUpdate: (newGraphState: GraphState) => void;
  selectedNodeId?: string;
  onClose: () => void;
}

export const GraphOperationsPanel: React.FC<GraphOperationsPanelProps> = ({
  graphState,
  onGraphUpdate,
  selectedNodeId,
  onClose
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cycles, setCycles] = useState<string[][]>([]);

  const handleOperation = async (operation: () => Promise<any>) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await operation();
      onGraphUpdate(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReparent = async () => {
    if (!selectedNodeId) {
      setError('Please select a node to reparent');
      return;
    }

    const newParentIds = prompt('Enter new parent node IDs (comma-separated):')?.split(',').map(id => id.trim()) || [];
    if (newParentIds.length === 0) return;

    await handleOperation(() => reparentNode(graphState, selectedNodeId, newParentIds));
  };

  const handleRemoveNode = async () => {
    if (!selectedNodeId) {
      setError('Please select a node to remove');
      return;
    }

    if (!confirm('Are you sure you want to remove this node?')) return;

    await handleOperation(() => removeNode(graphState, selectedNodeId));
  };

  const handleMergeNodes = async () => {
    if (!selectedNodeId) {
      setError('Please select a source node to merge');
      return;
    }

    const targetNodeId = prompt('Enter target node ID to merge into:');
    if (!targetNodeId) return;

    await handleOperation(() => mergeNodes(graphState, selectedNodeId, targetNodeId));
  };

  const handleSplitNode = async () => {
    if (!selectedNodeId) {
      setError('Please select a node to split');
      return;
    }

    const splitText = prompt('Enter split points (one per line, format: "prompt|response"):');
    if (!splitText) return;

    const splitPoints = splitText.split('\n').map(line => {
      const [prompt, response] = line.split('|');
      return { prompt: prompt?.trim() || '', response: response?.trim() || '' };
    }).filter(point => point.prompt || point.response);

    if (splitPoints.length === 0) return;

    await handleOperation(() => splitNode(graphState, selectedNodeId, splitPoints));
  };

  const handleRecomputeEmbeddings = async () => {
    await handleOperation(() => recomputeAllEmbeddings(graphState));
  };

  const handleFindCycles = async () => {
    await handleOperation(async () => {
      const result = await findCycles(graphState);
      setCycles(result.cycles);
      return graphState; // Don't update graph, just show cycles
    });
  };

  const handleBreakCycles = async () => {
    await handleOperation(() => breakCycles(graphState));
  };

  const handleDeleteEdges = async () => {
    const idsInput = prompt('Enter Edge IDs to delete (comma-separated):');
    if (!idsInput) return;
    const edgeIds = idsInput.split(',').map(id => id.trim()).filter(Boolean);
    if (edgeIds.length === 0) return;
    await handleOperation(() => deleteEdgesApi(graphState, edgeIds));
  };

  const handleDeleteNodesBatch = async () => {
    const idsInput = prompt('Enter Node IDs to delete (comma-separated):');
    if (!idsInput) return;
    const nodeIds = idsInput.split(',').map(id => id.trim()).filter(Boolean);
    if (nodeIds.length === 0) return;
    if (!confirm(`Delete ${nodeIds.length} node(s)? This will also remove connected edges.`)) return;
    await handleOperation(() => deleteNodesApi(graphState, nodeIds));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4 max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-white">Graph Operations</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="bg-red-900 text-red-200 p-3 rounded mb-4">
            {error}
          </div>
        )}

        {isLoading && (
          <div className="bg-blue-900 text-blue-200 p-3 rounded mb-4">
            Processing...
          </div>
        )}

        <div className="space-y-3">
          <div className="text-sm text-gray-300 mb-4">
            Selected Node: {selectedNodeId || 'None'}
          </div>

          <button
            onClick={handleReparent}
            disabled={!selectedNodeId || isLoading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Reparent Node
          </button>

          <button
            onClick={handleRemoveNode}
            disabled={!selectedNodeId || isLoading}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Remove Node
          </button>

          <button
            onClick={handleMergeNodes}
            disabled={!selectedNodeId || isLoading}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Merge Nodes
          </button>

          <button
            onClick={handleSplitNode}
            disabled={!selectedNodeId || isLoading}
            className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Split Node
          </button>

          <button
            onClick={handleRecomputeEmbeddings}
            disabled={isLoading}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Recompute Embeddings
          </button>

          <button
            onClick={handleFindCycles}
            disabled={isLoading}
            className="w-full bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Find Cycles
          </button>

          {cycles.length > 0 && (
            <div className="bg-yellow-900 text-yellow-200 p-3 rounded">
              <div className="font-semibold mb-2">Found {cycles.length} cycle(s):</div>
              {cycles.map((cycle, index) => (
                <div key={index} className="text-sm">
                  Cycle {index + 1}: {cycle.join(' → ')}
                </div>
              ))}
            </div>
          )}

          <button
            onClick={handleBreakCycles}
            disabled={isLoading || cycles.length === 0}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Break Cycles
          </button>

          <div className="pt-4 border-t border-gray-700" />

          <button
            onClick={handleDeleteEdges}
            disabled={isLoading}
            className="w-full bg-gray-600 hover:bg-gray-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Delete Edges (by IDs)
          </button>

          <button
            onClick={handleDeleteNodesBatch}
            disabled={isLoading}
            className="w-full bg-gray-600 hover:bg-gray-700 disabled:bg-gray-600 text-white px-4 py-2 rounded"
          >
            Delete Nodes (by IDs)
          </button>
        </div>

        <div className="mt-6 text-xs text-gray-400">
          <div className="mb-2">Graph Stats:</div>
          <div>Nodes: {graphState.nodes.length}</div>
          <div>Edges: {graphState.edges.length}</div>
        </div>
      </div>
    </div>
  );
};
