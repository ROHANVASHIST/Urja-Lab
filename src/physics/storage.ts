import { SYSTEM_MODULES } from './catalogue';
import { SavedRunSnapshot, SystemId } from './types';

export const STORAGE_RUNS_KEY = 'urjalab_saved_runs_v1';
export const STORAGE_BASELINE_KEY = 'urjalab_baseline_v1';
export const STORAGE_BUILDER_KEY = 'urjalab_builder_topologies_v1';
export const STORAGE_TOUR_DONE_KEY = 'urjalab_tour_completed_v1';

export interface BuilderNodeRecord {
  id: string;
  systemId: SystemId;
  label: string;
  x: number;
  y: number;
  params: Record<string, number>;
  faultMode?: 'nominal' | 'derated' | 'tripped';
}

export interface BuilderEdgeRecord {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
  portType: 'electrical' | 'fluid' | 'heat' | 'shaft' | 'fuel' | 'control';
}

export interface SavedBuilderTopology {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
}

export function loadSavedRuns(): SavedRunSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is SavedRunSnapshot =>
        Boolean(r && typeof r === 'object' && r.systemId && r.systemId in SYSTEM_MODULES),
    );
  } catch {
    return [];
  }
}

export function persistSavedRuns(runs: SavedRunSnapshot[]): void {
  try {
    localStorage.setItem(STORAGE_RUNS_KEY, JSON.stringify(runs.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadStoredBaseline(): SavedRunSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_BASELINE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRunSnapshot;
    if (parsed?.systemId && parsed.systemId in SYSTEM_MODULES) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function persistBaseline(snap: SavedRunSnapshot | null): void {
  try {
    if (snap) localStorage.setItem(STORAGE_BASELINE_KEY, JSON.stringify(snap));
    else localStorage.removeItem(STORAGE_BASELINE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedTopologies(): SavedBuilderTopology[] {
  try {
    const raw = localStorage.getItem(STORAGE_BUILDER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is SavedBuilderTopology =>
        Boolean(t && typeof t === 'object' && typeof t.id === 'string' && Array.isArray(t.nodes) && Array.isArray(t.edges)),
    );
  } catch {
    return [];
  }
}

export function persistSavedTopologies(topologies: SavedBuilderTopology[]): void {
  try {
    localStorage.setItem(STORAGE_BUILDER_KEY, JSON.stringify(topologies.slice(0, 25)));
  } catch {
    // ignore storage quota errors
  }
}

export const STORAGE_CUSTOM_PROFILES_KEY = 'urjalab_custom_profiles_v1';
export const STORAGE_ECON_KEY = 'urjalab_econ_assumptions_v1';

export interface StoredCustomProfile {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  solar: number[];
  wind: number[];
  demand: number[];
}

export function loadCustomWeatherProfiles(): StoredCustomProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is StoredCustomProfile =>
        Boolean(
          p &&
            typeof p.id === 'string' &&
            Array.isArray(p.solar) &&
            p.solar.length === 24 &&
            Array.isArray(p.wind) &&
            p.wind.length === 24 &&
            Array.isArray(p.demand) &&
            p.demand.length === 24,
        ),
    );
  } catch {
    return [];
  }
}

export function persistCustomWeatherProfiles(profiles: StoredCustomProfile[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_PROFILES_KEY, JSON.stringify(profiles.slice(0, 15)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadStoredEconAssumptions<T extends object>(fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_ECON_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...fallback, ...parsed } as T;
    }
  } catch {
    // ignore
  }
  return fallback;
}

export function persistEconAssumptions<T extends object>(assumptions: T): void {
  try {
    localStorage.setItem(STORAGE_ECON_KEY, JSON.stringify(assumptions));
  } catch {
    // ignore
  }
}

export function hasCompletedTour(): boolean {
  try {
    return localStorage.getItem(STORAGE_TOUR_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTourCompleted(): void {
  try {
    localStorage.setItem(STORAGE_TOUR_DONE_KEY, '1');
  } catch {
    // ignore
  }
}
