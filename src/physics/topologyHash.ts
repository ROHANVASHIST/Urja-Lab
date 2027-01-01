import { SYSTEM_MODULES } from './catalogue';
import { BuilderEdgeRecord, BuilderNodeRecord, SavedBuilderTopology } from './storage';
import { SystemId } from './types';

/**
 * Lightweight standalone decoder for #b=... Builder share links so App boot
 * does not pull the full 24h dispatch engine until Builder is opened.
 */
export function decodeTopologyHash(rawHash: string): SavedBuilderTopology | null {
  try {
    if (!rawHash || !rawHash.startsWith('#b=')) return null;
    const decoded = decodeURIComponent(escape(atob(decodeURIComponent(rawHash.slice(3)))));
    const parsed = JSON.parse(decoded) as {
      n?: string;
      v?: Array<{ i: string; s: string; l: string; x: number; y: number; p: Record<string, number>; f?: 'derated' | 'tripped' }>;
      e?: Array<{ i: string; a: string; b: string; c: string; d: string; t: BuilderEdgeRecord['portType'] }>;
    };
    if (!Array.isArray(parsed.v) || !Array.isArray(parsed.e)) return null;
    const validNodes: BuilderNodeRecord[] = parsed.v
      .filter((x) => x.s in SYSTEM_MODULES)
      .map((x) => ({
        id: x.i,
        systemId: x.s as SystemId,
        label: x.l || SYSTEM_MODULES[x.s as SystemId].shortName,
        x: Number.isFinite(x.x) ? x.x : 80,
        y: Number.isFinite(x.y) ? x.y : 80,
        params: x.p && typeof x.p === 'object' ? x.p : {},
        faultMode: x.f ?? 'nominal',
      }));
    const idSet = new Set(validNodes.map((n) => n.id));
    const validEdges: BuilderEdgeRecord[] = parsed.e
      .filter((x) => idSet.has(x.a) && idSet.has(x.c))
      .map((x) => ({
        id: x.i,
        fromNodeId: x.a,
        fromPortId: x.b,
        toNodeId: x.c,
        toPortId: x.d,
        portType: x.t,
      }));
    return {
      id: `shared-${Date.now()}`,
      name: parsed.n || 'Shared Build',
      description: `${validNodes.length} blocks · ${validEdges.length} shared links`,
      updatedAt: 'Shared link',
      nodes: validNodes,
      edges: validEdges,
    };
  } catch {
    return null;
  }
}
