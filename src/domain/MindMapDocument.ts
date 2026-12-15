import { IdeaNode } from '../patterns/composite/IdeaNode';
import type { MindMapComponent } from '../patterns/composite/MindMapComponent';
import type { DocumentStats, NodeId, SerializedDocument } from './types';

export class MindMapDocument {
  readonly id: string;
  title: string;
  readonly root: IdeaNode;

  constructor(id: string, title: string, root: IdeaNode) {
    this.id = id;
    this.title = title;
    this.root = root;
  }

  findNode(id: NodeId): MindMapComponent | null {
    return this.root.findById(id);
  }

  getStats(): DocumentStats {
    let totalNodes = 0;
    let ideaCount = 0;
    let noteCount = 0;
    let maxDepth = 0;

    this.root.traverse((node, depth) => {
      totalNodes += 1;
      if (node.kind === 'idea') {
        ideaCount += 1;
      } else {
        noteCount += 1;
      }
      if (depth > maxDepth) {
        maxDepth = depth;
      }
    });

    return { totalNodes, ideaCount, noteCount, maxDepth };
  }

  toSerialized(): SerializedDocument {
    return {
      id: this.id,
      title: this.title,
      root: this.root.toSerialized(),
    };
  }
}
