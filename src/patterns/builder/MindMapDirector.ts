import type { IdGenerator } from '../../domain/IdGenerator';
import type { MindMapDocument } from '../../domain/MindMapDocument';
import { MindMapBuilder } from './MindMapBuilder';

export type TemplateId = 'starter' | 'patterns' | 'roadmap';

/**
 * BUILDER PATTERN (Director)
 *
 * Encapsulates reusable construction recipes using `MindMapBuilder` to create
 * meaningful preset mind maps.
 */
export class MindMapDirector {
  private readonly idGenerator?: IdGenerator;

  constructor(idGenerator?: IdGenerator) {
    this.idGenerator = idGenerator;
  }

  createTemplate(templateId: TemplateId): MindMapDocument {
    switch (templateId) {
      case 'patterns':
        return this.createDesignPatternsMap();
      case 'roadmap':
        return this.createProjectRoadmapMap();
      case 'starter':
      default:
        return this.createStarterMap();
    }
  }

  createStarterMap(): MindMapDocument {
    return new MindMapBuilder(this.idGenerator)
      .withTitle('MindMap Studio Overview')
      .root('Mind-Map Studio', { color: '#4f46e5' })
      .addIdea('Tree Structure', { color: '#0ea5e9' })
      .enter()
      .addIdea('Composite Idea Nodes', { color: '#0ea5e9' })
      .addIdea('Drag to Reparent', { color: '#0ea5e9' })
      .addNote('Note leaves cannot have children')
      .up()
      .addIdea('Undo / Redo History', { color: '#10b981' })
      .enter()
      .addIdea('Command Stack', { color: '#10b981' })
      .addIdea('Duplicate Subtrees', { color: '#10b981' })
      .addNote('Shortcut: Cmd/Ctrl + Z & Cmd/Ctrl + D')
      .up()
      .addIdea('Views & Export', { color: '#f59e0b' })
      .enter()
      .addIdea('3 Layouts × 3 Styles', { color: '#f59e0b' })
      .addIdea('JSON / Markdown / Mermaid', { color: '#f59e0b' })
      .up()
      .build();
  }

  createDesignPatternsMap(): MindMapDocument {
    return new MindMapBuilder(this.idGenerator)
      .withTitle('GoF Patterns in This App')
      .root('Design Patterns', { color: '#4f46e5' })
      .addIdea('Creational', { color: '#0ea5e9' })
      .enter()
      .addIdea('Prototype', { color: '#0ea5e9' })
      .enter()
      .addNote('Deep-clones node subtrees')
      .up()
      .addIdea('Factory Method', { color: '#0ea5e9' })
      .enter()
      .addNote('Creates Ideas & NoteLeaves')
      .up()
      .addIdea('Builder', { color: '#0ea5e9' })
      .enter()
      .addNote('Fluent tree assembly & templates')
      .up()
      .up()
      .addIdea('Structural', { color: '#10b981' })
      .enter()
      .addIdea('Composite', { color: '#10b981' })
      .enter()
      .addNote('Uniform IdeaNode & NoteLeaf tree')
      .up()
      .addIdea('Bridge', { color: '#10b981' })
      .enter()
      .addNote('Layouts decoupled from RenderStyles')
      .up()
      .addIdea('Adapter', { color: '#10b981' })
      .enter()
      .addNote('JSON, Markdown & Mermaid I/O')
      .up()
      .up()
      .addIdea('Behavioral', { color: '#ec4899' })
      .enter()
      .addIdea('Command', { color: '#ec4899' })
      .enter()
      .addNote('Undo / Redo mutation stack')
      .up()
      .addIdea('Observer', { color: '#ec4899' })
      .enter()
      .addNote('UI sync & localStorage auto-save')
      .up()
      .addIdea('Chain of Responsibility', { color: '#ec4899' })
      .enter()
      .addNote('Pre-command tree invariant checks')
      .up()
      .up()
      .build();
  }

  createProjectRoadmapMap(): MindMapDocument {
    return new MindMapBuilder(this.idGenerator)
      .withTitle('Product Launch Roadmap')
      .root('Q2 Launch Plan', { color: '#4f46e5' })
      .addIdea('Discovery', { color: '#0ea5e9' })
      .enter()
      .addIdea('User Interviews', { color: '#0ea5e9' })
      .addIdea('Architecture Spec', { color: '#0ea5e9' })
      .addNote('Define domain invariants upfront')
      .up()
      .addIdea('Engineering', { color: '#10b981' })
      .enter()
      .addIdea('Core Domain Model', { color: '#10b981' })
      .addIdea('Interactive Canvas', { color: '#10b981' })
      .addIdea('Automated Tests', { color: '#10b981' })
      .up()
      .addIdea('Release', { color: '#f59e0b' })
      .enter()
      .addIdea('Documentation', { color: '#f59e0b' })
      .addIdea('Demo Walkthrough', { color: '#f59e0b' })
      .up()
      .build();
  }
}
