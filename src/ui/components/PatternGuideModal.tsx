interface PatternGuideModalProps {
  onClose: () => void;
}

const PATTERNS = [
  {
    name: 'Composite',
    category: 'Structural',
    path: 'src/patterns/composite/',
    role: 'Uniform tree interface (MindMapComponent) with composite IdeaNode branches and terminal NoteLeaf items.',
  },
  {
    name: 'Command',
    category: 'Behavioral',
    path: 'src/patterns/command/',
    role: 'Add, Edit, Delete, Move, Duplicate, and Collapse commands managed by CommandHistory for multi-step Undo/Redo.',
  },
  {
    name: 'Observer',
    category: 'Behavioral',
    path: 'src/patterns/observer/',
    role: 'Typed MindMapEventBus decouples domain mutations from React rendering and LocalStorageObserver auto-save.',
  },
  {
    name: 'Bridge',
    category: 'Structural',
    path: 'src/patterns/bridge/',
    role: 'Decouples Layout algorithms (Horizontal, Vertical, Radial) from RenderStyle implementors (Organic, Blueprint, Midnight).',
  },
  {
    name: 'Adapter',
    category: 'Structural',
    path: 'src/patterns/adapter/',
    role: 'Converts between internal Composite trees and JSON, Markdown Outline, and Mermaid Mindmap formats.',
  },
];

export function PatternGuideModal({ onClose }: PatternGuideModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Architecture & Design Patterns (5 Essential Patterns)</h2>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <table className="pattern-table">
            <thead>
              <tr>
                <th>Pattern</th>
                <th>Module</th>
                <th>Architectural Role</th>
              </tr>
            </thead>
            <tbody>
              {PATTERNS.map((p) => (
                <tr key={p.name}>
                  <td>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{p.category}</div>
                  </td>
                  <td>
                    <span className="pattern-path">{p.path}</span>
                  </td>
                  <td>{p.role}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div
            style={{
              fontSize: 12,
              color: '#475569',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: '10px 12px',
            }}
          >
            <strong>Intentionally omitted to avoid over-engineering:</strong>{' '}
            <em>Singleton</em> (dependency injection keeps state testable),{' '}
            <em>Abstract Factory</em> (Bridge separates visual styles and layouts cleanly), and{' '}
            <em>Factory Method, Builder, Prototype, Chain of Responsibility</em> (replaced by plain,
            idiomatic TypeScript functions in <code>src/domain/</code>).
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
