import { useEffect, useMemo, useRef, useState } from 'react';
import { LocalStorageObserver } from '../application/LocalStorageObserver';
import { MindMapController } from '../application/MindMapController';
import type { TemplateId } from '../domain/templates';
import type { LayoutKind, NodeId, StyleKind } from '../domain/types';
import type { FormatId } from '../patterns/adapter/FormatAdapter';
import type { LiveDragOffset, LiveResizeState } from '../patterns/bridge/LayoutEngine';
import { ImportExportModal } from './components/ImportExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { MindMapCanvas } from './components/MindMapCanvas';
import { PatternGuideModal } from './components/PatternGuideModal';
import { Toolbar } from './components/Toolbar';

interface ToastState {
  message: string;
  tag?: string;
  variant: 'error' | 'info';
}

export function App() {
  const controllerRef = useRef<MindMapController | null>(null);
  if (!controllerRef.current) {
    const tempStorage = new LocalStorageObserver(() => controllerRef.current!.getDocument());
    const savedDoc = tempStorage.loadDocument();
    const savedView = tempStorage.loadViewSettings();

    const controller = new MindMapController({
      document: savedDoc ?? undefined,
      layout: savedView?.layout,
      style: savedView?.style,
    });
    const storageObserver = new LocalStorageObserver(() => controller.getDocument());
    controller.subscribe(storageObserver.handleEvent);
    controllerRef.current = controller;
  }
  const controller = controllerRef.current;

  const [revision, setRevision] = useState(0);
  const [editingId, setEditingId] = useState<NodeId | null>(null);
  const [liveDrag, setLiveDrag] = useState<LiveDragOffset | null>(null);
  const [liveResize, setLiveResize] = useState<LiveResizeState | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [showImportExport, setShowImportExport] = useState(false);
  const [showPatterns, setShowPatterns] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (next: ToastState) => {
    setToast(next);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  };

  // OBSERVER PATTERN: React UI subscribes to domain EventBus
  useEffect(() => {
    const unsubscribe = controller.subscribe((event) => {
      if (event.type === 'validation:failed') {
        showToast({
          message: event.message,
          tag: event.rule,
          variant: 'error',
        });
        return;
      }
      setRevision((v) => v + 1);
    });
    return () => {
      unsubscribe();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [controller]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping || showImportExport || showPatterns) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const selectedId = controller.getSelectedId();

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          controller.redo();
        } else {
          controller.undo();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        controller.redo();
        return;
      }

      if (mod && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault();
        controller.duplicateNode(selectedId);
        return;
      }

      if (!selectedId) {
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        const created = controller.addNode(selectedId, 'idea', 'New Idea');
        if (created) {
          setEditingId(created);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const created = controller.addSibling(selectedId, 'idea', 'New Idea');
        if (created) {
          setEditingId(created);
        }
      } else if (e.key === 'F2') {
        e.preventDefault();
        setEditingId(selectedId);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        controller.deleteNode(selectedId);
      } else if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        controller.reorderSibling(selectedId, -1);
      } else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        controller.reorderSibling(selectedId, 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controller, showImportExport, showPatterns]);

  // Recompute view projection whenever domain revision, drag, or resize changes
  const scene = useMemo(() => {
    void revision;
    return controller.getSceneGraph(liveDrag, liveResize);
  }, [controller, revision, liveDrag, liveResize]);

  const selectedNode = controller.getSelectedNode();
  const stats = controller.getStats();
  const history = controller.getHistory();
  const hasCustomPositions = controller.hasCustomPositions();

  const handleAddStandaloneIdea = () => {
    const createdId = controller.addStandaloneNode('idea', 'New Idea');
    if (createdId) {
      setEditingId(createdId);
    }
  };

  const handleAddStandaloneNote = () => {
    const createdId = controller.addStandaloneNode('note', 'Sticky note');
    if (createdId) {
      setEditingId(createdId);
    }
  };

  const handleAddChildIdea = () => {
    const parentId = controller.getSelectedId() ?? controller.getDocument().root.id;
    const createdId = controller.addNode(parentId, 'idea', 'New Idea');
    if (createdId) {
      setEditingId(createdId);
    }
  };

  const handleAddChildNote = () => {
    const parentId = controller.getSelectedId() ?? controller.getDocument().root.id;
    const createdId = controller.addNode(parentId, 'note', 'Note detail');
    if (createdId) {
      setEditingId(createdId);
    }
  };

  const handleDuplicate = () => {
    const id = controller.getSelectedId();
    if (id) {
      controller.duplicateNode(id);
    }
  };

  const handleDelete = () => {
    const id = controller.getSelectedId();
    if (id) {
      controller.deleteNode(id);
    }
  };

  const handleLayoutChange = (layout: LayoutKind) => {
    controller.setLayout(layout);
    setFitSignal((n) => n + 1);
  };

  const handleStyleChange = (style: StyleKind) => {
    controller.setStyle(style);
  };

  const handleLoadTemplate = (template: TemplateId) => {
    controller.loadTemplate(template);
    setEditingId(null);
    setFitSignal((n) => n + 1);
    showToast({ message: `Loaded "${template}" template.`, variant: 'info' });
  };

  const handleImport = (format: FormatId, raw: string) => {
    controller.importDocument(format, raw);
    setEditingId(null);
    setFitSignal((n) => n + 1);
    showToast({ message: `Imported mind map via ${format.toUpperCase()} adapter.`, variant: 'info' });
  };

  return (
    <div className="app-shell">
      <Toolbar
        hasSelection={Boolean(selectedNode)}
        canAddChild={Boolean(selectedNode?.isComposite())}
        isRootSelected={Boolean(selectedNode?.isRoot())}
        canUndo={controller.canUndo()}
        canRedo={controller.canRedo()}
        layout={controller.getLayoutKind()}
        style={controller.getStyleKind()}
        onAddStandaloneIdea={handleAddStandaloneIdea}
        onAddStandaloneNote={handleAddStandaloneNote}
        onAddChildIdea={handleAddChildIdea}
        onDuplicate={handleDuplicate}
        onDelete={handleDelete}
        onUndo={() => controller.undo()}
        onRedo={() => controller.redo()}
        onLayoutChange={handleLayoutChange}
        onStyleChange={handleStyleChange}
        onLoadTemplate={handleLoadTemplate}
        onOpenImportExport={() => setShowImportExport(true)}
        onOpenPatterns={() => setShowPatterns(true)}
      />

      {toast && (
        <div className={`toast ${toast.variant}`} role="status">
          {toast.tag && <span className="toast-tag">{toast.tag}</span>}
          <span>{toast.message}</span>
        </div>
      )}

      <main className="workspace">
        <MindMapCanvas
          scene={scene}
          selectedId={controller.getSelectedId()}
          editingId={editingId}
          fitSignal={fitSignal}
          hasCustomPositions={hasCustomPositions}
          isDescendant={(ancestorId, candidateId) => controller.isDescendant(ancestorId, candidateId)}
          onSelect={(id) => controller.selectNode(id)}
          onStartEdit={(id) => setEditingId(id)}
          onCommitEdit={(id, text) => {
            controller.editNode(id, { text });
            setEditingId(null);
          }}
          onCancelEdit={() => setEditingId(null)}
          onCreateNoteAt={(worldX, worldY) => {
            const createdId = controller.addFloatingNote(worldX, worldY, 'Sticky note');
            if (createdId) {
              setEditingId(createdId);
            }
          }}
          onCreateIdeaAt={(worldX, worldY) => {
            const createdId = controller.addIdeaAt(worldX, worldY, 'New Idea');
            if (createdId) {
              setEditingId(createdId);
            }
          }}
          onDragPreview={setLiveDrag}
          onRepositionNode={(nodeId, dx, dy) => controller.repositionNode(nodeId, dx, dy)}
          onResizePreview={setLiveResize}
          onResizeNode={(nodeId, width, height) => controller.resizeNode(nodeId, width, height)}
          onResetPositions={() => controller.resetPositions()}
          onMoveNode={(nodeId, newParentId) => controller.moveNode(nodeId, newParentId)}
          onToggleCollapse={(nodeId) => controller.toggleCollapse(nodeId)}
        />

        <InspectorPanel
          selectedNode={selectedNode}
          stats={stats}
          history={history}
          onRename={(id, text) => controller.editNode(id, { text })}
          onColorChange={(id, color) => controller.editNode(id, { color })}
          onReorder={(nodeId, delta) => controller.reorderSibling(nodeId, delta)}
          onAddIdea={handleAddChildIdea}
          onAddNote={handleAddChildNote}
          onDuplicate={handleDuplicate}
          onDetach={(id) => controller.detachNode(id)}
          onToggleCollapse={(id) => controller.toggleCollapse(id)}
          onDelete={handleDelete}
        />
      </main>

      {showImportExport && (
        <ImportExportModal
          formats={controller.getAvailableFormats()}
          onExport={(fmt) => controller.exportDocument(fmt)}
          onImport={handleImport}
          onClose={() => setShowImportExport(false)}
        />
      )}

      {showPatterns && <PatternGuideModal onClose={() => setShowPatterns(false)} />}
    </div>
  );
}
