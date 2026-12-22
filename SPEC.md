# Mind-Map Creation Tool (`Խելքագծի ստեղծման գործիք`) — Architecture Specification

## 1. Overview & Goals

Build a local-first, interactive Mind-Map web application where users can create, edit, organize, reparent, duplicate, and visualize idea trees with reliable **Undo / Redo**, import/export support, and multiple layouts and themes.

The codebase is intentionally architected around a cohesive subset of Gang of Four (GoF) design patterns where **each pattern solves a concrete domain or architectural problem** and lives in a clearly inspectable module.

---

## 2. Technology Stack

- **Runtime & Build**: Node.js + Vite + TypeScript (strict mode)
- **UI Layer**: React 19 (thin presentation layer subscribed to the framework-agnostic domain controller)
- **Canvas Rendering**: Interactive SVG scene graph (pan, zoom, drag-and-drop reparenting, crisp connectors at any zoom level)
- **Testing**: Vitest (unit & integration tests covering every design pattern, tree invariants, undo/redo, validation, layouts, and format adapters)
- **Persistence**: Browser `localStorage` via an Observer subscriber

### Architectural Boundary

All core logic and design patterns live in pure, framework-agnostic TypeScript (`src/patterns/` and `src/application/`). React components (`src/ui/`) only dispatch high-level operations to `MindMapController` and render the `SceneGraph` produced by the Bridge layer.

---

## 3. Domain Model & Constraints

### Tree Invariants
1. Every document has exactly one root `IdeaNode` (`parent === null`).
2. The root node cannot be deleted or reparented.
3. Only composite `IdeaNode` instances may have children; terminal `NoteLeaf` instances cannot accept children.
4. No cycles are permitted: a node cannot be moved onto itself or any of its descendants.
5. Node labels must be non-empty after trimming.
6. Every mutating user action is validated by `validateOperation()` (`src/domain/validation.ts`) and executed as a **Command** so Undo/Redo is guaranteed consistent.

### Core Data Types
- `NodeId`: unique string identifier
- `NodeKind`: `'idea' | 'note'`
- `NodeMetadata`: `{ color?: string; icon?: string; createdAt: string; collapsed?: boolean }`
- `MindMapDocument`: `{ id: string; title: string; root: IdeaNode }`
- `SceneGraph`: `{ nodes: PositionedNode[]; edges: RenderedEdge[]; bounds: Bounds; theme: ThemeTokens }`

---

## 4. Design Patterns Architecture

### Chosen Subset (5 Essential Patterns)

Only patterns that genuinely earn their abstraction cost are used:

| # | Pattern | Module Path | Architectural Responsibility |
|---|---------|-------------|------------------------------|
| 1 | **Composite** | `src/patterns/composite/` | Uniform tree hierarchy: `MindMapComponent` base, `IdeaNode` (composite branch with children), and `NoteLeaf` (terminal leaf annotation). Supports uniform traversal, subtree lookup, depth/size queries, and serialization. |
| 2 | **Command** | `src/patterns/command/` | `MindMapCommand` interface + concrete commands (`AddNodeCommand`, `EditNodeCommand`, `DeleteNodeCommand`, `MoveNodeCommand`, `DuplicateSubtreeCommand`, `ToggleCollapseCommand`) managed by `CommandHistory` for multi-level Undo/Redo. |
| 3 | **Observer** | `src/patterns/observer/` | Typed `MindMapEventBus` (`EventSubject` / `EventObserver`) decoupling domain mutations from React view updates and `LocalStorageObserver` auto-save persistence. |
| 4 | **Bridge** | `src/patterns/bridge/` | Separates Layout Abstraction (`HorizontalTreeLayout`, `VerticalTreeLayout`, `RadialTreeLayout`) from Visual/Connector Style Implementor (`OrganicCurvedStyle`, `BlueprintOrthogonalStyle`, `MidnightNeonStyle`), enabling 3×3 orthogonal combinations into a pure `SceneGraph`. |
| 5 | **Adapter** | `src/patterns/adapter/` | `MindMapFormatAdapter` target interface with `JsonFormatAdapter`, `MarkdownOutlineAdapter`, and `MermaidMindmapAdapter` translating between internal Composite trees and external text/data formats. |

### Intentionally Omitted Patterns (and Rationale)
- **Singleton**: Injecting `MindMapEventBus`, `CommandHistory`, and `MindMapController` instances avoids hidden global state and enables isolated unit tests.
- **Abstract Factory**: **Bridge** already decouples visual style families from layout algorithms without redundant factory hierarchies.
- **Factory Method, Builder, Prototype, Chain of Responsibility**: In TypeScript, plain domain functions (`createNode`, `cloneSubtree`, `buildDocumentFromBlueprint`, `validateOperation` in `src/domain/`) express these tasks more directly with less indirection and boilerplate.

---

## 5. Folder Structure

```text
mindmap/
├── SPEC.md
├── README.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── domain/
│   │   ├── types.ts
│   │   ├── IdGenerator.ts
│   │   ├── MindMapDocument.ts
│   │   ├── nodeOperations.ts
│   │   ├── templates.ts
│   │   └── validation.ts
│   ├── patterns/
│   │   ├── composite/
│   │   │   ├── MindMapComponent.ts
│   │   │   ├── IdeaNode.ts
│   │   │   └── NoteLeaf.ts
│   │   ├── observer/
│   │   │   └── EventBus.ts
│   │   ├── command/
│   │   │   ├── MindMapCommand.ts
│   │   │   ├── CommandHistory.ts
│   │   │   └── commands.ts
│   │   ├── bridge/
│   │   │   ├── RenderStyle.ts
│   │   │   ├── LayoutEngine.ts
│   │   │   └── SceneGraph.ts
│   │   └── adapter/
│   │       ├── FormatAdapter.ts
│   │       ├── JsonFormatAdapter.ts
│   │       ├── MarkdownOutlineAdapter.ts
│   │       └── MermaidMindmapAdapter.ts
│   ├── application/
│   │   ├── MindMapController.ts
│   │   └── LocalStorageObserver.ts
│   └── ui/
│       ├── App.tsx
│       ├── styles.css
│       └── components/
│           ├── Toolbar.tsx
│           ├── MindMapCanvas.tsx
│           ├── InspectorPanel.tsx
│           ├── ImportExportModal.tsx
│           └── PatternGuideModal.tsx
└── tests/
    └── patterns.test.ts
```

---

## 6. Functional Requirements

1. **Tree Operations**:
   - Add child Idea node (`Tab` / toolbar) or terminal Note leaf
   - Add sibling Idea node (`Enter`)
   - Inline text editing (double-click or `F2`) and color customization
   - Drag any node freely on the canvas to reposition it (undoable, with **Auto-Align** reset), drop onto another composite idea to reparent, or reorder siblings in the Inspector (`Alt+↑` / `Alt+↓`)
   - Duplicate an entire node subtree (`Cmd/Ctrl+D`)
   - Delete a node and its subtree (`Delete` / `Backspace`)
   - Collapse / expand composite branches with descendant counter badges
2. **Undo / Redo (Command)**:
   - Full undo/redo stacks (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z` / `Cmd/Ctrl+Y`)
   - Visible command history log in the Inspector sidebar
3. **Layouts & Styles (Bridge)**:
   - Switch layouts live: Horizontal Tree, Vertical Tree, Radial Mind Map
   - Switch styles live: Organic Curved, Blueprint Orthogonal, Midnight Neon
4. **Templates & Import/Export (Adapter)**:
   - Load preset mind maps from declarative blueprints
   - Import/export JSON, Markdown outlines, and Mermaid mind-map syntax
5. **Local Persistence (Observer)**:
   - Automatic save to `localStorage` on every document change
6. **Validation Feedback**:
   - Clear non-blocking toast messages when an invalid action is attempted (e.g., moving a node into its descendant or adding a child to a Note leaf).
