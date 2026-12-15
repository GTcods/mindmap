import { useEffect, useState } from 'react';
import type { DocumentStats, NodeId } from '../../domain/types';
import type { HistoryEntry } from '../../patterns/command/CommandHistory';
import type { IdeaNode } from '../../patterns/composite/IdeaNode';
import type { MindMapComponent } from '../../patterns/composite/MindMapComponent';

const COLOR_SWATCHES = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#64748b',
];

interface InspectorPanelProps {
  selectedNode: MindMapComponent | null;
  compositeNodes: IdeaNode[];
  stats: DocumentStats;
  history: HistoryEntry[];
  onRename: (nodeId: NodeId, text: string) => void;
  onColorChange: (nodeId: NodeId, color: string) => void;
  onMove: (nodeId: NodeId, newParentId: NodeId) => void;
  onReorder: (nodeId: NodeId, delta: -1 | 1) => void;
  onAddIdea: () => void;
  onAddNote: () => void;
  onDuplicate: () => void;
  onToggleCollapse: (nodeId: NodeId) => void;
  onDelete: () => void;
}

export function InspectorPanel({
  selectedNode,
  compositeNodes,
  stats,
  history,
  onRename,
  onColorChange,
  onMove,
  onReorder,
  onAddIdea,
  onAddNote,
  onDuplicate,
  onToggleCollapse,
  onDelete,
}: InspectorPanelProps) {
  const [draftText, setDraftText] = useState(selectedNode?.text ?? '');

  useEffect(() => {
    setDraftText(selectedNode?.text ?? '');
  }, [selectedNode?.id, selectedNode?.text]);

  const commitText = () => {
    if (!selectedNode) {
      return;
    }
    if (draftText.trim() !== selectedNode.text) {
      onRename(selectedNode.id, draftText);
    }
  };

  const parent = selectedNode?.getParent() ?? null;
  const siblingCount = parent ? parent.getChildren().length : 0;
  const siblingIndex =
    selectedNode && parent ? parent.getChildren().findIndex((c) => c.id === selectedNode.id) : -1;

  const validMoveTargets = selectedNode
    ? compositeNodes.filter(
        (candidate) =>
          candidate.id !== selectedNode.id && !selectedNode.isAncestorOf(candidate.id),
      )
    : [];

  return (
    <aside className="inspector">
      <div className="inspector-section">
        <div className="inspector-title">
          <span>Selected Node</span>
          {selectedNode && (
            <span className={`kind-badge ${selectedNode.kind}`}>
              {selectedNode.kind === 'idea' ? 'IdeaNode · Composite' : 'NoteLeaf · Leaf'}
            </span>
          )}
        </div>

        {!selectedNode ? (
          <div className="history-empty">Click any node on the canvas to inspect or edit it.</div>
        ) : (
          <>
            <div className="field-group">
              <label className="field-label" htmlFor="node-label-input">
                Label
              </label>
              <input
                id="node-label-input"
                className="text-input"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onBlur={commitText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitText();
                    (e.target as HTMLInputElement).blur();
                  } else if (e.key === 'Escape') {
                    setDraftText(selectedNode.text);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Accent Color</span>
              <div className="swatch-row">
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    className={`swatch ${selectedNode.metadata.color === swatch ? 'active' : ''}`}
                    style={{ backgroundColor: swatch }}
                    onClick={() => onColorChange(selectedNode.id, swatch)}
                    aria-label={`Set color ${swatch}`}
                  />
                ))}
              </div>
            </div>

            {!selectedNode.isRoot() && (
              <div className="field-group">
                <label className="field-label" htmlFor="reparent-select">
                  Parent Node (Move / Reparent)
                </label>
                <select
                  id="reparent-select"
                  className="select-control"
                  value={parent?.id ?? ''}
                  onChange={(e) => onMove(selectedNode.id, e.target.value)}
                >
                  {validMoveTargets.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {'— '.repeat(candidate.getDepth())}
                      {candidate.text}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!selectedNode.isRoot() && siblingCount > 1 && (
              <div className="field-group">
                <span className="field-label">Sibling Order</span>
                <div className="action-grid">
                  <button
                    className="btn"
                    disabled={siblingIndex <= 0}
                    onClick={() => onReorder(selectedNode.id, -1)}
                  >
                    ↑ Move Up
                  </button>
                  <button
                    className="btn"
                    disabled={siblingIndex >= siblingCount - 1}
                    onClick={() => onReorder(selectedNode.id, 1)}
                  >
                    ↓ Move Down
                  </button>
                </div>
              </div>
            )}

            <div className="field-group">
              <span className="field-label">
                Depth {selectedNode.getDepth()} · Subtree {selectedNode.getSubtreeSize()} node
                {selectedNode.getSubtreeSize() === 1 ? '' : 's'}
              </span>
              <div className="action-grid">
                <button
                  className="btn"
                  disabled={!selectedNode.isComposite()}
                  onClick={onAddIdea}
                >
                  + Child Idea
                </button>
                <button
                  className="btn"
                  disabled={!selectedNode.isComposite()}
                  onClick={onAddNote}
                >
                  + Child Note
                </button>
                {selectedNode.isComposite() && selectedNode.getChildren().length > 0 && (
                  <button
                    className="btn"
                    onClick={() => onToggleCollapse(selectedNode.id)}
                  >
                    {selectedNode.metadata.collapsed ? 'Expand' : 'Collapse'}
                  </button>
                )}
                {!selectedNode.isRoot() && (
                  <button className="btn" onClick={onDuplicate}>
                    Duplicate
                  </button>
                )}
                {!selectedNode.isRoot() && (
                  <button className="btn btn-danger" onClick={onDelete}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="inspector-section">
        <div className="inspector-title">
          <span>Tree Metrics</span>
        </div>
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">{stats.totalNodes}</div>
            <div className="stat-label">Nodes</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.ideaCount}</div>
            <div className="stat-label">Ideas</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.noteCount}</div>
            <div className="stat-label">Notes</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.maxDepth}</div>
            <div className="stat-label">Depth</div>
          </div>
        </div>
      </div>

      <div className="inspector-section" style={{ flex: 1 }}>
        <div className="inspector-title">
          <span>Command History</span>
          <span>{history.length}</span>
        </div>
        {history.length === 0 ? (
          <div className="history-empty">
            No commands yet. Add, edit, move, or duplicate a node to populate Undo/Redo history.
          </div>
        ) : (
          <div className="history-list">
            {[...history].reverse().map((entry, idx) => (
              <div
                key={`${entry.timestamp}-${idx}`}
                className={`history-item ${entry.state === 'undone' ? 'undone' : ''}`}
              >
                <span>{entry.description}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
