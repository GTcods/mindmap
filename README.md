# MindMap Studio (`Խելքագծի ստեղծման գործիք`)

An interactive, local-first Mind-Map creation web application built with **TypeScript, React, and Vite**, structured around a clean subset of **9 Gang of Four (GoF) design patterns**.

## Run Locally

```bash
npm install
npm run dev
```

Open the local Vite URL (default `http://localhost:5173`).

### Tests & Production Build

```bash
npm test
npm run build
```

---

## Core Features

- **Tree Editing**: Add branchable `IdeaNode`s (`Tab` for child, `Enter` for sibling) and terminal `NoteLeaf` annotations, inline double-click/`F2` editing, color customization, and branch collapse/expand.
- **Move / Reparent Nodes**: Drag any non-root node onto another node on the canvas, or use the Inspector's parent dropdown and sibling reorder controls (`Alt+↑` / `Alt+↓`).
- **Duplicate Subtrees**: Deep-clone any node and its entire descendant subtree (`Cmd/Ctrl+D`).
- **Undo / Redo**: Full multi-step command history (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z` / `Cmd/Ctrl+Y`) with a live Command History panel.
- **Layouts × Styles**: Switch orthogonally between **Horizontal Tree**, **Vertical Tree**, and **Radial Map** layouts and **Organic Curved**, **Blueprint Orthogonal**, and **Midnight Neon** themes.
- **Import / Export**: Convert mind maps to/from **JSON**, **Markdown Outline**, and **Mermaid Mindmap** syntax.
- **Auto-Save**: Changes persist automatically to browser `localStorage`.

---

## Design Patterns Architecture

See [`SPEC.md`](./SPEC.md) for the full architectural specification and rationale.

| Pattern | Location | Role |
|---|---|---|
| **Composite** | `src/patterns/composite/` | Uniform tree hierarchy (`MindMapComponent`, `IdeaNode`, `NoteLeaf`). |
| **Prototype** | `src/patterns/prototype/` | Deep subtree cloning with freshly generated IDs (`Duplicate Branch`). |
| **Factory Method** | `src/patterns/factory/` | Typed node creation (`IdeaNodeCreator`, `NoteLeafCreator`) with default metadata/colors. |
| **Builder** | `src/patterns/builder/` | Fluent tree builder (`MindMapBuilder`) + preset templates (`MindMapDirector`). |
| **Command** | `src/patterns/command/` | Reversible mutations (`Add`, `Edit`, `Delete`, `Move`, `Duplicate`, `Collapse`) + `CommandHistory`. |
| **Observer** | `src/patterns/observer/` | Typed `MindMapEventBus` decoupling domain state from React UI and `LocalStorageObserver`. |
| **Chain of Responsibility** | `src/patterns/chain/` | 5-validator pre-execution pipeline guarding tree invariants (cycle prevention, root/leaf protection, non-empty text). |
| **Bridge** | `src/patterns/bridge/` | Decouples 3 Layout abstractions from 3 `RenderStyle` implementors (9 combinations). |
| **Adapter** | `src/patterns/adapter/` | Import/export adapters for JSON, Markdown Outline, and Mermaid Mindmap formats. |
