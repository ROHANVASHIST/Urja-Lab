import * as THREE from 'three';
import { ActiveFault, PartDoc, SystemId, WarningItem } from '../physics/types';

export type OverlayMode = 'off' | 'thermal' | 'stress';

// FLIR-inspired Thermal colormap stops (cool cobalt -> cyan -> yellow -> orange -> crimson)
const T_C0 = new THREE.Color('#1d4ed8');
const T_C1 = new THREE.Color('#06b6d4');
const T_C2 = new THREE.Color('#eab308');
const T_C3 = new THREE.Color('#f97316');
const T_C4 = new THREE.Color('#dc2626');
const T_C5 = new THREE.Color('#fee2e2');

// FEA Von Mises Mechanical Stress colormap stops (slate -> sky -> emerald -> amber -> magenta-red)
const S_C0 = new THREE.Color('#334155');
const S_C1 = new THREE.Color('#0284c7');
const S_C2 = new THREE.Color('#10b981');
const S_C3 = new THREE.Color('#f59e0b');
const S_C4 = new THREE.Color('#e11d48');

export const THERMAL_LEGEND_CSS =
  'linear-gradient(90deg, #1d4ed8 0%, #06b6d4 28%, #eab308 55%, #f97316 78%, #dc2626 94%, #fee2e2 100%)';

export const STRESS_LEGEND_CSS =
  'linear-gradient(90deg, #334155 0%, #0284c7 28%, #10b981 56%, #f59e0b 78%, #e11d48 100%)';

const FAULT_SIGNAL_KEYS = [
  'stall',
  'scram',
  'quench',
  'misfire',
  'trip',
  'leak',
  'locked',
  'acid',
  'dusty',
  'draw',
  'bypass',
  'veer',
  'fault',
  'flood',
  'freeze',
  'hammer',
  'overtemp',
  'surge',
  'blockage',
  'short',
  'gust',
];

const THERMAL_HOT_RE =
  /combustor|burner|furnace|boiler|reactor|core|plasma|divertor|blanket|receiver|stack|cell|cathode|anode|electroly|heater|steam|turbine|superheat|exhaust|reformer|haber|salt|hot tank|heat exch|evap|condens|battery|pack|module|inverter|converter|bus|cable|transformer|rectifier/i;

const THERMAL_COOL_RE =
  /foundation|base|pad|mast|tower|nacelle shell|housing|enclosure|frame|support|pier|dam|wall|containment|shield|cold tank|reservoir|ground|soil|road|intake|ambient/i;

const STRESS_HOT_RE =
  /blade|rotor|shaft|hub|gear|gearbox|bearing|drivetrain|turbine|compressor|piston|crank|connecting rod|flywheel|wheel|vessel|drum|penstock|valve|pipe|header|flange|nozzle|tower|mast|spar|buoy|mooring|cable|tower|frame|structure|spring|cylinder|manifold|coil|magnet/i;

const STRESS_LOW_RE =
  /solar|pv|panel|mirror|heliostat|control|sensor|meter|display|panel|ground|road|building|house|reservoir|lake|water|tank|foundation|base/i;

export interface SystemThermalCondition {
  loadFactor: number;
  isPeak: boolean;
  hasFault: boolean;
  faultSeverity: number; // 0..1
  faultLabel: string | null;
  activeFaultIds: string[];
}

export interface OverlaySummary {
  mode: OverlayMode;
  peakField: number; // 0..1
  avgField: number; // 0..1
  hottestPartId: string | null;
  hottestPartName: string;
  peakDisplay: string;
  minDisplay: string;
  midDisplay: string;
  condition: SystemThermalCondition;
}

/**
 * Sample a smooth FLIR-style thermal color for normalized t in [0, 1].
 */
export function sampleThermalColor(t: number, out = new THREE.Color()): THREE.Color {
  const u = Math.max(0, Math.min(1, t));
  if (u < 0.28) return out.copy(T_C0).lerp(T_C1, u / 0.28);
  if (u < 0.55) return out.copy(T_C1).lerp(T_C2, (u - 0.28) / 0.27);
  if (u < 0.78) return out.copy(T_C2).lerp(T_C3, (u - 0.55) / 0.23);
  if (u < 0.94) return out.copy(T_C3).lerp(T_C4, (u - 0.78) / 0.16);
  return out.copy(T_C4).lerp(T_C5, (u - 0.94) / 0.06);
}

/**
 * Sample a smooth FEA Von Mises mechanical stress color for normalized t in [0, 1].
 */
export function sampleStressColor(t: number, out = new THREE.Color()): THREE.Color {
  const u = Math.max(0, Math.min(1, t));
  if (u < 0.28) return out.copy(S_C0).lerp(S_C1, u / 0.28);
  if (u < 0.56) return out.copy(S_C1).lerp(S_C2, (u - 0.28) / 0.28);
  if (u < 0.78) return out.copy(S_C2).lerp(S_C3, (u - 0.56) / 0.22);
  return out.copy(S_C3).lerp(S_C4, (u - 0.78) / 0.22);
}

export function sampleOverlayColor(mode: OverlayMode, t: number, out = new THREE.Color()): THREE.Color {
  return mode === 'stress' ? sampleStressColor(t, out) : sampleThermalColor(t, out);
}

/**
 * Backward-compatible normalized load factor helper [0..1] from simulation signals.
 */
export function computeSignalLoadFactor(signals: Record<string, number>): number {
  const vals = Object.values(signals).filter((v) => Number.isFinite(v));
  if (vals.length === 0) return 0.45;
  const candidates = [
    signals.powerNorm,
    signals.loadFactor,
    signals.heatNorm,
    signals.tempNorm,
    signals.stressNorm,
    signals.qNorm,
    signals.flowNorm,
    signals.speedNorm,
    signals.chargeNorm,
    signals.iNorm,
    signals.dniNorm,
    signals.efficiency,
    signals.activity,
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (candidates.length > 0) {
    const normalized = candidates.map((v) => (v > 1.5 ? v / 100 : v));
    const avg = normalized.reduce((a, b) => a + b, 0) / normalized.length;
    return Math.max(0.1, Math.min(1, avg));
  }
  const maxV = Math.max(...vals.map((v) => Math.abs(v)));
  if (maxV <= 1.2) return Math.max(0.12, Math.min(1, maxV));
  return Math.max(0.18, Math.min(0.95, 1 - Math.exp(-maxV / 120)));
}

/**
 * Evaluate live system-wide load, peak operation, and active fault status.
 */
export function computeSystemCondition(
  signals: Record<string, number>,
  warnings: WarningItem[] = [],
  activeFaults: ActiveFault[] = [],
  operatingTone?: 'nominal' | 'limited' | 'warning' | 'fault',
): SystemThermalCondition {
  const loadFactor = computeSignalLoadFactor(signals);
  const activeSignalFaults = FAULT_SIGNAL_KEYS.filter((k) => {
    const v = signals[k];
    return typeof v === 'number' && v >= 0.5;
  });

  const faultWarning = warnings.find((w) => w.severity === 'fault');
  const limitWarning = warnings.find((w) => w.severity === 'limit' || w.severity === 'warning');

  const hasFault =
    activeFaults.length > 0 ||
    activeSignalFaults.length > 0 ||
    Boolean(faultWarning) ||
    operatingTone === 'fault';

  const isPeak =
    hasFault ||
    loadFactor >= 0.72 ||
    Boolean(limitWarning) ||
    operatingTone === 'warning' ||
    operatingTone === 'limited';

  const faultSeverity = hasFault
    ? Math.min(1, 0.72 + activeFaults.length * 0.14 + activeSignalFaults.length * 0.1)
    : limitWarning
      ? 0.45
      : Math.max(0, (loadFactor - 0.65) * 1.4);

  const faultLabel = hasFault
    ? faultWarning?.code?.replace(/_/g, ' ') || activeSignalFaults[0] || 'Fault Active'
    : limitWarning
      ? limitWarning.code?.replace(/_/g, ' ') || 'Peak Load'
      : isPeak
        ? 'Peak Operation'
        : null;

  return {
    loadFactor,
    isPeak,
    hasFault,
    faultSeverity,
    faultLabel,
    activeFaultIds: activeFaults.map((f) => f.id),
  };
}

/**
 * Return a physically grounded thermal or mechanical stress baseline [0..1] for one component.
 */
export function computePartBaseField(
  part: PartDoc | undefined,
  systemId: SystemId,
  partIndex: number,
  totalParts: number,
  signals: Record<string, number>,
  warnings: WarningItem[] = [],
  activeFaults: ActiveFault[] = [],
  mode: OverlayMode = 'thermal',
  operatingTone?: 'nominal' | 'limited' | 'warning' | 'fault',
): number {
  const cond = computeSystemCondition(signals, warnings, activeFaults, operatingTone);
  const text = part ? `${part.name} ${part.role} ${part.id}` : '';
  const relIdx = totalParts > 1 ? partIndex / (totalParts - 1) : 0.5;

  let roleAffinity = 0.52;
  if (mode === 'stress') {
    if (STRESS_HOT_RE.test(text)) roleAffinity = 0.78;
    else if (STRESS_LOW_RE.test(text)) roleAffinity = 0.3;
    else roleAffinity = 0.44 + relIdx * 0.18;
  } else {
    if (THERMAL_HOT_RE.test(text)) roleAffinity = 0.8;
    else if (THERMAL_COOL_RE.test(text)) roleAffinity = 0.26;
    else roleAffinity = 0.42 + (1 - relIdx) * 0.18;
  }

  // System-specific physics boosts
  if (mode === 'thermal') {
    if (
      systemId === 'nuclear' ||
      systemId === 'fusion' ||
      systemId === 'steam-plant' ||
      systemId === 'gas-turbine' ||
      systemId === 'ic-engine' ||
      systemId === 'csp' ||
      systemId === 'thermal-storage' ||
      systemId === 'geothermal'
    ) {
      roleAffinity = Math.min(1, roleAffinity + 0.14);
    }
    if (typeof signals.tempNorm === 'number' && Number.isFinite(signals.tempNorm)) {
      roleAffinity = roleAffinity * 0.65 + Math.max(0.05, Math.min(1, signals.tempNorm)) * 0.35;
    }
  } else {
    if (
      systemId === 'wind' ||
      systemId === 'wind-farm' ||
      systemId === 'hydro' ||
      systemId === 'pumped-hydro' ||
      systemId === 'tidal' ||
      systemId === 'wave' ||
      systemId === 'flywheel' ||
      systemId === 'ic-engine' ||
      systemId === 'gas-turbine'
    ) {
      roleAffinity = Math.min(1, roleAffinity + 0.14);
    }
    if (typeof signals.speedNorm === 'number' && Number.isFinite(signals.speedNorm)) {
      roleAffinity = roleAffinity * 0.65 + Math.max(0.05, Math.min(1, signals.speedNorm)) * 0.35;
    }
  }

  // Combine system load, component affinity, and fault spike
  let field = 0.12 + cond.loadFactor * 0.42 + roleAffinity * 0.34;
  if (cond.isPeak && roleAffinity > 0.6) {
    field += 0.12;
  }
  if (cond.hasFault) {
    // Concentrate fault spikes sharply onto relevant thermal or mechanical load-bearing parts
    const faultWeight = roleAffinity > 0.62 ? 1.0 : roleAffinity > 0.42 ? 0.55 : 0.25;
    field += cond.faultSeverity * 0.34 * faultWeight;
  }

  return Math.max(0.06, Math.min(1, field));
}

/**
 * Modulate a component's base field with local vertical/spatial gradient and subtle dynamic ripple
 * during peak load or fault conditions.
 */
export function computePartOverlayValue(
  baseField: number,
  spatialNorm: number,
  elapsedSim: number,
  hasFault: boolean,
  isPeak: boolean,
  seed = 0,
): number {
  const grad = (spatialNorm - 0.5) * 0.22;
  const rippleAmp = hasFault ? 0.085 : isPeak ? 0.032 : 0.012;
  const rippleFreq = hasFault ? 5.2 : isPeak ? 2.4 : 1.1;
  const ripple = Math.sin(elapsedSim * rippleFreq + seed * 1.7 + spatialNorm * 3.1) * rippleAmp;
  return Math.max(0.04, Math.min(1, baseField + grad + ripple));
}

/**
 * Convert normalized field [0..1] to human-readable engineering scale estimate per system.
 */
export function formatFieldReading(
  value01: number,
  mode: OverlayMode,
  systemId: SystemId,
): string {
  const u = Math.max(0, Math.min(1, value01));
  if (mode === 'stress') {
    const pct = Math.round(u * 100);
    return `${pct}% yield`;
  }
  // Approximate physical temperature envelope per system family
  let minC = 20;
  let maxC = 110;
  if (systemId === 'fusion') {
    minC = 45;
    maxC = 950;
  } else if (systemId === 'gas-turbine' || systemId === 'ic-engine') {
    minC = 35;
    maxC = 1150;
  } else if (systemId === 'steam-plant' || systemId === 'csp' || systemId === 'thermal-storage') {
    minC = 30;
    maxC = 620;
  } else if (systemId === 'nuclear') {
    minC = 35;
    maxC = 365;
  } else if (systemId === 'geothermal' || systemId === 'biomass' || systemId === 'chp-orc' || systemId === 'synfuels') {
    minC = 25;
    maxC = 310;
  } else if (systemId === 'fuel-cell' || systemId === 'electrolyser' || systemId === 'battery' || systemId === 'flow-battery') {
    minC = 20;
    maxC = 95;
  }
  const tempC = Math.round(minC + u * (maxC - minC));
  return `${tempC} °C`;
}

/**
 * Compute live summary telemetry displayed on the 3D overlay legend.
 */
export function computeOverlaySummary(
  parts: PartDoc[],
  systemId: SystemId,
  signals: Record<string, number>,
  warnings: WarningItem[] = [],
  activeFaults: ActiveFault[] = [],
  mode: OverlayMode,
  operatingTone?: 'nominal' | 'limited' | 'warning' | 'fault',
): OverlaySummary {
  const condition = computeSystemCondition(signals, warnings, activeFaults, operatingTone);
  let peakField = 0;
  let sumField = 0;
  let hottestPartId: string | null = null;
  let hottestPartName = 'System Assembly';

  parts.forEach((p, idx) => {
    const f = computePartBaseField(
      p,
      systemId,
      idx,
      parts.length,
      signals,
      warnings,
      activeFaults,
      mode === 'off' ? 'thermal' : mode,
      operatingTone,
    );
    sumField += f;
    if (f > peakField) {
      peakField = f;
      hottestPartId = p.id;
      hottestPartName = p.name;
    }
  });

  const avgField = parts.length > 0 ? sumField / parts.length : condition.loadFactor;
  const effMode = mode === 'off' ? 'thermal' : mode;

  return {
    mode,
    peakField,
    avgField,
    hottestPartId,
    hottestPartName,
    peakDisplay: formatFieldReading(peakField, effMode, systemId),
    minDisplay: formatFieldReading(0.12, effMode, systemId),
    midDisplay: formatFieldReading(0.55, effMode, systemId),
    condition,
  };
}
