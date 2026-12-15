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
6. Every mutating user action flows through **Chain of Responsibility** validation and executes as a **Command** so Undo/Redo is guaranteed consistent.

### Core Data Types
- `NodeId`: unique string identifier
- `NodeKind`: `'idea' | 'note'`
- `NodeMetadata`: `{ color?: string; icon?: string; createdAt: string; collapsed?: boolean }`
- `MindMapDocument`: `{ id: string; title: string; root: IdeaNode }`
- `SceneGraph`: `{ nodes: PositionedNode[]; edges: RenderedEdge[]; bounds: Bounds; theme: ThemeTokens }`

---

## 4. Design Patterns Architecture

### Chosen Subset (9 Patterns)

| # | Pattern | Module Path | Architectural Responsibility |
|---|---------|-------------|------------------------------|
| 1 | **Composite** | `src/patterns/composite/` | Uniform tree hierarchy: `MindMapComponent` base, `IdeaNode` (composite branch with children), and `NoteLeaf` (terminal leaf annotation). Supports uniform traversal, subtree lookup, depth/size queries, and cloning. |
| 2 | **Prototype** | `src/patterns/prototype/` | `Prototype<T>` interface implemented by `MindMapComponent` for deep-cloning a node or entire subtree with freshly generated IDs ("Duplicate Branch" feature). |
| 3 | **Factory Method** | `src/patterns/factory/` | `NodeCreator` base creator with `IdeaNodeCreator` and `NoteLeafCreator` subclasses (plus `NodeFactoryRegistry`) encapsulating ID generation, depth-aware color defaults, and metadata initialization. |
| 4 | **Builder** | `src/patterns/builder/` | `MindMapBuilder` fluent API (`root`, `addIdea`, `addNote`, `enter`, `up`, `build`) + `MindMapDirector` to construct preset starter mind maps and test fixtures cleanly. |
| 5 | **Command** | `src/patterns/command/` | `MindMapCommand` interface + concrete commands (`AddNodeCommand`, `EditNodeCommand`, `DeleteNodeCommand`, `MoveNodeCommand`, `DuplicateSubtreeCommand`, `ToggleCollapseCommand`) managed by `CommandHistory` for multi-level Undo/Redo. |
| 6 | **Observer** | `src/patterns/observer/` | Typed `EventBus` (`Subject` / `Observer`) decoupling domain mutations from React view updates, `localStorage` auto-save persistence, and live document statistics/activity logs. |
| 7 | **Chain of Responsibility** | `src/patterns/chain/` | Modular pre-execution validation pipeline (`NodeExistsValidator` → `RootProtectionValidator` → `LeafParentValidator` → `CyclePreventionValidator` → `NonEmptyTextValidator`) guarding all mutations before commands execute. |
| 8 | **Bridge** | `src/patterns/bridge/` | Separates Layout Abstraction (`HorizontalTreeLayout`, `VerticalTreeLayout`, `RadialTreeLayout`) from Visual/Connector Style Implementor (`OrganicCurvedStyle`, `BlueprintOrthogonalStyle`, `MidnightNeonStyle`), enabling 3×3 orthogonal combinations into a pure `SceneGraph`. |
| 9 | **Adapter** | `src/patterns/adapter/` | `MindMapFormatAdapter` target interface with `JsonFormatAdapter`, `MarkdownOutlineAdapter`, and `MermaidMindmapAdapter` translating between internal Composite trees and external text/data formats. |

### Intentionally Excluded Patterns (and Rationale)
- **Singleton**: Avoided intentionally. Injecting `EventBus`, `CommandHistory`, and `MindMapController` instances avoids hidden global state and enables isolated, deterministic unit tests.
- **Abstract Factory**: Not needed because **Bridge** already decouples visual theme families from layout algorithms, and **Factory Method** cleanly handles individual node creation without redundant product-family boilerplate.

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
│   │   └── MindMapDocument.ts
│   ├── patterns/
│   │   ├── prototype/
│   │   │   └── Prototype.ts
│   │   ├── composite/
│   │   │   ├── MindMapComponent.ts
│   │   │   ├── IdeaNode.ts
│   │   │   └── NoteLeaf.ts
│   │   ├── factory/
│   │   │   └── NodeFactory.ts
│   │   ├── builder/
│   │   │   ├── MindMapBuilder.ts
│   │   │   └── MindMapDirector.ts
│   │   ├── observer/
│   │   │   └── EventBus.ts
│   │   ├── chain/
│   │   │   └── ValidationChain.ts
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
   - Move / reparent any non-root node via **drag-and-drop onto target node** OR via the **Inspector parent selector & sibling reorder controls**
   - Duplicate an entire node subtree (`Cmd/Ctrl+D`)
   - Delete a node and its subtree (`Delete` / `Backspace`)
   - Collapse / expand composite branches with descendant counter badges
2. **Undo / Redo**:
   - Full undo/redo stacks (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z` / `Cmd/Ctrl+Y`)
   - Visible command history log in the Inspector sidebar
3. **Layouts & Styles (Bridge)**:
   - Switch layouts live: Horizontal Tree, Vertical Tree, Radial Mind Map
   - Switch styles live: Organic Curved, Blueprint Orthogonal, Midnight Neon
4. **Templates (Builder)** & **Import/Export (Adapter)**:
   - Load preset mind maps via `MindMapDirector`
   - Import/export JSON, Markdown outlines, and Mermaid mind-map syntax
5. **Local Persistence (Observer)**:
   - Automatic save to `localStorage` on every document change with a Reset button
6. **Validation Feedback (Chain of Responsibility)**:
   - Clear non-blocking toast messages when an invalid action is attempted (e.g., moving a node into its descendant or adding a child to a Note leaf).
