import type { StyleKind } from '../../domain/types';
import type { Point, ThemeTokens } from './SceneGraph';

export type EdgeOrientation = 'horizontal' | 'vertical' | 'radial';

/**
 * BRIDGE PATTERN (Implementor Interface)
 *
 * Defines visual styling tokens and edge path geometry independently of which
 * tree layout algorithm computes node coordinates.
 */
export interface RenderStyle {
  readonly kind: StyleKind;
  getTheme(): ThemeTokens;
  buildEdgePath(from: Point, to: Point, orientation: EdgeOrientation): string;
  getEdgeWidth(depth: number): number;
}

/**
 * BRIDGE PATTERN (Concrete Implementor 1 — Organic Curved)
 */
export class OrganicCurvedStyle implements RenderStyle {
  readonly kind = 'organic' as const;

  getTheme(): ThemeTokens {
    return {
      id: 'organic',
      name: 'Organic Curved',
      canvasBg: '#f8fafc',
      gridColor: '#e2e8f0',
      nodeBg: '#ffffff',
      nodeText: '#0f172a',
      noteBg: '#fefce8',
      noteText: '#713f12',
      rootText: '#ffffff',
      borderRadius: 14,
      shadow: '0 4px 14px rgba(15, 23, 42, 0.08)',
      edgeOpacity: 0.85,
      isDark: false,
    };
  }

  buildEdgePath(from: Point, to: Point, orientation: EdgeOrientation): string {
    if (orientation === 'vertical') {
      const midY = (from.y + to.y) / 2;
      return `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`;
    }
    if (orientation === 'radial') {
      const cx = (from.x + to.x) / 2 + (to.y - from.y) * 0.12;
      const cy = (from.y + to.y) / 2 - (to.x - from.x) * 0.12;
      return `M ${from.x} ${from.y} Q ${cx} ${cy}, ${to.x} ${to.y}`;
    }
    const midX = (from.x + to.x) / 2;
    return `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
  }

  getEdgeWidth(depth: number): number {
    return Math.max(1.8, 3.2 - depth * 0.45);
  }
}

/**
 * BRIDGE PATTERN (Concrete Implementor 2 — Blueprint Orthogonal)
 */
export class BlueprintOrthogonalStyle implements RenderStyle {
  readonly kind = 'blueprint' as const;

  getTheme(): ThemeTokens {
    return {
      id: 'blueprint',
      name: 'Blueprint Orthogonal',
      canvasBg: '#eff6ff',
      gridColor: '#bfdbfe',
      nodeBg: '#ffffff',
      nodeText: '#1e3a8a',
      noteBg: '#f0f9ff',
      noteText: '#0369a1',
      rootText: '#ffffff',
      borderRadius: 4,
      shadow: '0 2px 6px rgba(30, 58, 138, 0.12)',
      edgeOpacity: 0.9,
      isDark: false,
    };
  }

  buildEdgePath(from: Point, to: Point, orientation: EdgeOrientation): string {
    if (orientation === 'vertical') {
      const midY = (from.y + to.y) / 2;
      return `M ${from.x} ${from.y} L ${from.x} ${midY} L ${to.x} ${midY} L ${to.x} ${to.y}`;
    }
    if (orientation === 'radial') {
      const midX = from.x + (to.x - from.x) * 0.5;
      return `M ${from.x} ${from.y} L ${midX} ${from.y} L ${to.x} ${to.y}`;
    }
    const midX = (from.x + to.x) / 2;
    return `M ${from.x} ${from.y} L ${midX} ${from.y} L ${midX} ${to.y} L ${to.x} ${to.y}`;
  }

  getEdgeWidth(): number {
    return 2;
  }
}

/**
 * BRIDGE PATTERN (Concrete Implementor 3 — Midnight Neon)
 */
export class MidnightNeonStyle implements RenderStyle {
  readonly kind = 'midnight' as const;

  getTheme(): ThemeTokens {
    return {
      id: 'midnight',
      name: 'Midnight Neon',
      canvasBg: '#0b1120',
      gridColor: '#1e293b',
      nodeBg: '#162033',
      nodeText: '#f1f5f9',
      noteBg: '#1e293b',
      noteText: '#fde68a',
      rootText: '#ffffff',
      borderRadius: 12,
      shadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
      edgeOpacity: 0.92,
      isDark: true,
    };
  }

  buildEdgePath(from: Point, to: Point, orientation: EdgeOrientation): string {
    if (orientation === 'vertical') {
      const dy = (to.y - from.y) * 0.55;
      return `M ${from.x} ${from.y} C ${from.x} ${from.y + dy}, ${to.x} ${to.y - dy}, ${to.x} ${to.y}`;
    }
    if (orientation === 'radial') {
      return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
    }
    const dx = (to.x - from.x) * 0.55;
    return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
  }

  getEdgeWidth(depth: number): number {
    return Math.max(1.8, 2.8 - depth * 0.3);
  }
}

export function createRenderStyle(kind: StyleKind): RenderStyle {
  switch (kind) {
    case 'blueprint':
      return new BlueprintOrthogonalStyle();
    case 'midnight':
      return new MidnightNeonStyle();
    case 'organic':
    default:
      return new OrganicCurvedStyle();
  }
}
