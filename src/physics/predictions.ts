import { SystemId } from './types';

export interface PredictionChallenge {
  id: string;
  systemId: SystemId;
  prompt: string;
  options: { id: string; label: string }[];
  correctOptionId: string;
  explanation: string;
  suggestedParamChange?: string;
}

/**
 * Curated "Predict, Then Run" experiments (Section 10 Learning priority).
 * Helps engineering students link governing equations to observed 3D dynamics.
 */
export const PREDICTION_CHALLENGES: Record<SystemId, PredictionChallenge> = {
  wind: {
    id: 'wind-cubic-law',
    systemId: 'wind',
    prompt: 'Below rated wind speed (Region 2), if wind speed doubles from 5 m/s to 10 m/s at fixed Cp, how does available wind power change?',
    options: [
      { id: '2x', label: 'Doubles (2×)' },
      { id: '4x', label: 'Quadruples (4×)' },
      { id: '8x', label: 'Increases 8×' },
    ],
    correctOptionId: '8x',
    explanation: 'Because P_wind = ½ρAv³, power scales with the cube of wind speed (2³ = 8). Above rated power, pitch control feathers the blades to cap electrical export.',
    suggestedParamChange: 'Try moving Wind Speed from 5 to 10 m/s in Controls.',
  },
  'solar-pv': {
    id: 'pv-temp-effect',
    systemId: 'solar-pv',
    prompt: 'On a clear sunny noon, if ambient air temperature jumps by +20 °C at constant irradiance, what happens to PV output?',
    options: [
      { id: 'up', label: 'Increases slightly' },
      { id: 'same', label: 'Stays unchanged' },
      { id: 'down', label: 'Drops due to lower Voc' },
    ],
    correctOptionId: 'down',
    explanation: 'Higher cell temperature raises diode saturation current I₀ exponentially, depressing open-circuit voltage Voc (~−0.3%/°C) and net efficiency.',
    suggestedParamChange: 'Inject Cell Heat Spike or raise Ambient Temperature.',
  },
  battery: {
    id: 'batt-cold-sag',
    systemId: 'battery',
    prompt: 'When discharging the same pack at 1C in −10 °C weather compared to 25 °C, what happens to terminal voltage?',
    options: [
      { id: 'higher', label: 'Rises higher than OCV' },
      { id: 'sag', label: 'Sags much lower under load' },
      { id: 'unchanged', label: 'Unchanged at fixed SOC' },
    ],
    correctOptionId: 'sag',
    explanation: 'Arrhenius kinetics increase internal resistance R₀ sharply at cold temperatures, enlarging the ohmic drop I·R₀ and generating more I²R Joule heat.',
    suggestedParamChange: 'Select the Cold Weather (−10 °C) preset.',
  },
  microgrid: {
    id: 'mg-island-freq',
    systemId: 'microgrid',
    prompt: 'When the grid feeder trips while local load exceeds renewable generation and battery headroom, what happens to bus frequency?',
    options: [
      { id: 'drops', label: 'Drops below 50 Hz (droop)' },
      { id: 'fixed', label: 'Stays locked at 50.00 Hz' },
      { id: 'rises', label: 'Rises above 51 Hz' },
    ],
    correctOptionId: 'drops',
    explanation: 'Without the stiff utility grid tie, active power deficit slows synchronous/grid-forming droop frequency below nominal 50 Hz.',
    suggestedParamChange: 'Click Grid Feeder Trip in the bottom dock.',
  },
  hydro: {
    id: 'hydro-pipe-diameter',
    systemId: 'hydro',
    prompt: 'If penstock diameter is reduced while keeping the same flow rate Q, how does friction head loss h_f react?',
    options: [
      { id: 'linear', label: 'Increases linearly' },
      { id: 'steep', label: 'Spikes sharply (~1/D⁵)' },
      { id: 'drop', label: 'Decreases slightly' },
    ],
    correctOptionId: 'steep',
    explanation: 'Because velocity v = Q/(πD²/4), Darcy-Weisbach loss h_f = f(L/D)v²/(2g) scales inversely with the fifth power of pipe diameter (1/D⁵).',
    suggestedParamChange: 'Compare Alpine Francis vs High Friction Loss presets.',
  },
  'heat-pump': {
    id: 'hp-temp-lift',
    systemId: 'heat-pump',
    prompt: 'Lowering hydronic supply temperature from 55 °C (radiators) to 35 °C (underfloor) at 7 °C outdoor air will:',
    options: [
      { id: 'boost', label: 'Substantially boost COP' },
      { id: 'drop', label: 'Cut COP in half' },
      { id: 'none', label: 'Leave COP unchanged' },
    ],
    correctOptionId: 'boost',
    explanation: 'Carnot COP = T_hot / (T_hot − T_cold). Shrinking the temperature lift ΔT reduces the compressor work required per kilowatt of delivered heat.',
    suggestedParamChange: 'Lower Heating Supply Temp from 55 to 35 °C.',
  },
  electrolyser: {
    id: 'elec-current-density',
    systemId: 'electrolyser',
    prompt: 'Raising PEM current density from 0.6 A/cm² to 2.8 A/cm² produces more H₂ per cell, but what happens to stack HHV efficiency?',
    options: [
      { id: 'rises', label: 'Increases because of higher flow' },
      { id: 'drops', label: 'Drops because V_cell climbs above 2.0 V' },
      { id: 'constant', label: 'Stays constant at 100%' },
    ],
    correctOptionId: 'drops',
    explanation: 'Stack HHV efficiency is (1.481 V / V_cell) × η_F. Higher current density amplifies ohmic (j·r_Ω) and bubble concentration overpotentials, converting extra input power into waste heat.',
    suggestedParamChange: 'Compare Part-Load High Efficiency vs High-Density Overload presets.',
  },
  'steam-plant': {
    id: 'steam-supercritical',
    systemId: 'steam-plant',
    prompt: 'What happens to net thermal efficiency when steam pressure crosses water’s critical point (220.64 bar) and live steam temperature rises from 540 °C to 620 °C?',
    options: [
      { id: 'higher', label: 'Rises significantly toward ~43–48%' },
      { id: 'lower', label: 'Falls because boiling stops' },
      { id: 'same', label: 'Unchanged if fuel input is fixed' },
    ],
    correctOptionId: 'higher',
    explanation: 'Above 220.64 bar, water transitions continuously without latent boiling. Higher mean heat-addition temperature lifts the Carnot ceiling η = 1 − T_cond/T_steam and improves net Rankine efficiency.',
    suggestedParamChange: 'Switch between Subcritical and Ultra-Supercritical presets.',
  },
  'fuel-cell': {
    id: 'fc-flooding-cliff',
    systemId: 'fuel-cell',
    prompt: 'During cathode water flooding at high load current density, why does fuel cell voltage suddenly collapse?',
    options: [
      { id: 'act', label: 'Higher activation energy at startup' },
      { id: 'conc', label: 'O₂ starvation spikes concentration loss' },
      { id: 'ocv', label: 'Standard reversible voltage doubles' },
    ],
    correctOptionId: 'conc',
    explanation: 'Liquid water blocks gas-diffusion pores in the cathode, starving catalyst sites of oxygen. The exponential concentration term m·exp(n·j) collapses cell voltage and converts H₂ enthalpy to waste heat.',
    suggestedParamChange: 'Click Cathode Water Flooding in the bottom dock.',
  },
};
