import type { TemplateId } from '../../domain/templates';
import type { LayoutKind, StyleKind } from '../../domain/types';

interface ToolbarProps {
  hasSelection: boolean;
  canAddChild: boolean;
  isRootSelected: boolean;
  canUndo: boolean;
  canRedo: boolean;
  layout: LayoutKind;
  style: StyleKind;
  onAddStandaloneIdea: () => void;
  onAddStandaloneNote: () => void;
  onAddChildIdea: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onLayoutChange: (layout: LayoutKind) => void;
  onStyleChange: (style: StyleKind) => void;
  onLoadTemplate: (template: TemplateId) => void;
  onOpenImportExport: () => void;
  onOpenPatterns: () => void;
}

export function Toolbar({
  hasSelection,
  canAddChild,
  isRootSelected,
  canUndo,
  canRedo,
  layout,
  style,
  onAddStandaloneIdea,
  onAddStandaloneNote,
  onAddChildIdea,
  onDuplicate,
  onDelete,
  onUndo,
  onRedo,
  onLayoutChange,
  onStyleChange,
  onLoadTemplate,
  onOpenImportExport,
  onOpenPatterns,
}: ToolbarProps) {
  return (
    <header className="toolbar">
      <div className="toolbar-group">
        <div className="brand">
          <span className="brand-dot" />
          <span>MindMap Studio</span>
        </div>

        <div className="toolbar-divider" />

        <button
          className="btn btn-primary"
          onClick={onAddStandaloneIdea}
          title="Create a new standalone Idea (starts its own tree)"
        >
          + Idea
        </button>
        <button
          className="btn"
          onClick={onAddStandaloneNote}
          title="Create a new standalone yellow sticky note"
        >
          + Note
        </button>
        <button
          className="btn"
          onClick={onAddChildIdea}
          disabled={!hasSelection || !canAddChild}
          title="Add a connected child Idea under the selected node (Tab)"
        >
          + Child
        </button>
        <button
          className="btn"
          onClick={onDuplicate}
          disabled={!hasSelection || isRootSelected}
          title="Duplicate selected subtree (Cmd/Ctrl+D)"
        >
          Duplicate
        </button>
        <button
          className="btn btn-danger"
          onClick={onDelete}
          disabled={!hasSelection || isRootSelected}
          title="Delete selected node and subtree (Backspace/Delete)"
        >
          Delete
        </button>

        <div className="toolbar-divider" />

        <button
          className="btn"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo last command (Cmd/Ctrl+Z)"
        >
          ↶ Undo
        </button>
        <button
          className="btn"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo command (Cmd/Ctrl+Shift+Z)"
        >
          ↷ Redo
        </button>
      </div>

      <div className="toolbar-group">
        <span className="select-label">Layout</span>
        <select
          className="select-control"
          value={layout}
          onChange={(e) => onLayoutChange(e.target.value as LayoutKind)}
          aria-label="Layout algorithm"
        >
          <option value="horizontal">Horizontal Tree</option>
          <option value="vertical">Vertical Tree</option>
          <option value="radial">Radial Map</option>
        </select>

        <span className="select-label">Style</span>
        <select
          className="select-control"
          value={style}
          onChange={(e) => onStyleChange(e.target.value as StyleKind)}
          aria-label="Render style"
        >
          <option value="organic">Organic Curved</option>
          <option value="blueprint">Blueprint Orthogonal</option>
          <option value="midnight">Midnight Neon</option>
        </select>

        <div className="toolbar-divider" />

        <select
          className="select-control"
          defaultValue=""
          onChange={(e) => {
            const val = e.target.value as TemplateId | '';
            if (val) {
              onLoadTemplate(val);
              e.target.value = '';
            }
          }}
          aria-label="Load template"
        >
          <option value="" disabled>
            Templates…
          </option>
          <option value="starter">Starter Overview</option>
          <option value="patterns">GoF Design Patterns</option>
        </select>

        <button className="btn" onClick={onOpenImportExport}>
          Import / Export
        </button>
        <button className="btn" onClick={onOpenPatterns}>
          Patterns (5)
        </button>
      </div>
    </header>
  );
}
