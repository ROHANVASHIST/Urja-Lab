export type SystemId =
  | 'wind'
  | 'solar-pv'
  | 'battery'
  | 'microgrid'
  | 'hydro'
  | 'heat-pump'
  | 'electrolyser'
  | 'steam-plant'
  | 'fuel-cell'
  | 'wind-farm'
  | 'csp'
  | 'geothermal'
  | 'tidal'
  | 'wave'
  | 'biomass'
  | 'gas-turbine'
  | 'ic-engine'
  | 'chp-orc'
  | 'nuclear'
  | 'fusion'
  | 'pumped-hydro'
  | 'flywheel'
  | 'supercapacitor'
  | 'thermal-storage'
  | 'flow-battery'
  | 'synfuels'
  | 'transmission-grid'
  | 'building-ev'
  | 'district-heating'
  | 'energy-planning';

export type SystemFamily =
  | 'Renewable generation'
  | 'Thermal and nuclear'
  | 'Storage and fuels'
  | 'Networks, conversion and demand';

export type FidelityLevel = 'L1' | 'L2' | 'L3';

export type ValidationLevel = 1 | 2 | 3 | 4;

export interface ParameterDef {
  id: string;
  label: string;
  symbol: string;
  unit: string;
  group: string;
  min: number;
  max: number;
  /** Physical valid range for the model; outside this triggers a warning, never silent clamping */
  validMin: number;
  validMax: number;
  step: number;
  defaultValue: number;
  description: string;
}

export interface PresetDef {
  id: string;
  label: string;
  description: string;
  params: Record<string, number>;
  source?: string;
}

export interface FaultDef {
  id: string;
  label: string;
  description: string;
  durationSec: number;
  /** Effect summary displayed when injected */
  effectSummary: string;
}

export interface EquationEntry {
  label: string;
  formula: string;
  note?: string;
}

export type PortType = 'electrical' | 'fluid' | 'heat' | 'shaft' | 'fuel' | 'control';

export interface PortDef {
  id: string;
  label: string;
  type: PortType;
  direction: 'in' | 'out' | 'bidirectional';
  unit: string;
}

export interface PartDoc {
  id: string;
  name: string;
  role: string;
  summary: string;
  equations: EquationEntry[];
  assumptions: string[];
  validRange: string;
  references: string[];
  /** Parameter IDs linked to this component for live limits inspection in Explain panel */
  relatedParamIds?: string[];
  /** Default camera focus target in 3D space (optional) */
  focusTarget?: [number, number, number];
}

export interface OutputMetric {
  id: string;
  label: string;
  value: number;
  unit: string;
  precision?: number;
  secondary?: string;
  tone?: 'neutral' | 'primary' | 'warning' | 'danger' | 'positive';
}

export interface SankeyNode {
  id: string;
  label: string;
  column: 0 | 1 | 2;
  color: string;
  value: number;
  unit: string;
}

export interface SankeyLink {
  source: string;
  target: string;
  value: number;
  color: string;
  label?: string;
}

export interface SankeyData {
  unit: string;
  nodes: SankeyNode[];
  links: SankeyLink[];
  /** Total energy balance residual as percentage (0 = exact closure) */
  balanceResidualPct: number;
}

export interface CurvePoint {
  x: number;
  y: number;
  y2?: number;
}

export interface CurveData {
  title: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  y2Label?: string;
  y2Unit?: string;
  points: CurvePoint[];
  /** Highlighted current operating point */
  marker?: { x: number; y: number; label: string };
  referenceLine?: { value: number; label: string; axis: 'x' | 'y' };
  altText: string;
}

export interface TimeSeriesSample {
  t: number;
  values: Record<string, number>;
}

export interface ChannelDef {
  key: string;
  label: string;
  unit: string;
  color: string;
}

export interface ValidationBenchmark {
  name: string;
  referenceTool: string;
  metric: string;
  referenceValue: number;
  modelValue: number;
  unit: string;
  errorPct: number;
  tolerancePct: number;
  passed: boolean;
}

export interface ValidationInfo {
  level: ValidationLevel;
  statusLabel: string;
  conservationNote: string;
  maxErrorPct: number;
  tolerancePct: number;
  benchmarks: ValidationBenchmark[];
  checks: {
    level: ValidationLevel;
    title: string;
    description: string;
    passed: boolean;
  }[];
}

export interface WarningItem {
  code: string;
  severity: 'warning' | 'limit' | 'fault';
  message: string;
}

export interface SimulationOutput {
  headline: OutputMetric[];
  diagnostics: OutputMetric[];
  sankey: SankeyData;
  curve: CurveData;
  warnings: WarningItem[];
  /** Numeric map passed to 3D scene driver & CSV export */
  signals: Record<string, number>;
  /** Key values logged into the live time-series buffer */
  channels: Record<string, number>;
  /** Human-readable status text (never hue-only) */
  operatingState: string;
  operatingTone: 'nominal' | 'limited' | 'warning' | 'fault';
}

export interface DynamicState {
  t: number;
  /** Flexible state variables keyed per model */
  vars: Record<string, number>;
}

export interface ActiveFault {
  id: string;
  startedAt: number;
  endsAt: number;
}

export interface SystemModule {
  id: SystemId;
  name: string;
  shortName: string;
  family: SystemFamily;
  phase: number;
  version: string;
  fidelity: FidelityLevel[];
  tagline: string;
  coreModel: string;
  referenceTools: string;
  parameters: ParameterDef[];
  presets: PresetDef[];
  faults: FaultDef[];
  parts: PartDoc[];
  ports?: PortDef[];
  channels: ChannelDef[];
  references: string[];
  validation: ValidationInfo;
  createInitialState: (params: Record<string, number>) => DynamicState;
  step: (
    state: DynamicState,
    params: Record<string, number>,
    dt: number,
    activeFaults: ActiveFault[],
  ) => { nextState: DynamicState; output: SimulationOutput };
}

export interface SavedRunSnapshot {
  id: string;
  label: string;
  systemId: SystemId;
  modelVersion: string;
  createdAt: string;
  params: Record<string, number>;
  output: SimulationOutput;
}

export interface CatalogEntry {
  name: string;
  family: SystemFamily;
  coreModel: string;
  referenceTools: string;
  phase: number;
  systemId?: SystemId;
}
