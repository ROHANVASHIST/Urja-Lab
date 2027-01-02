import type { SystemId } from './types';

export type WeatherCondition = 'clear' | 'partly-cloudy' | 'overcast' | 'storm';

export interface CityPreset {
  id: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  climateTag: string;
  peakIrradianceWm2: number;
  meanWindMs: number;
  ambientTempC: number;
  defaultTimeOfDay: number;
  defaultWeather: WeatherCondition;
  gridCarbonGPerKwh: number;
  tariffUSDPerMWh: number;
  pvSoilingPct: number;
  /** 12 normalized monthly multipliers (Jan..Dec) */
  monthlySolar: number[];
  monthlyWind: number[];
  monthlyDemand: number[];
}

export const CITY_PRESETS: CityPreset[] = [
  {
    id: 'phoenix',
    name: 'Phoenix',
    country: 'USA',
    region: 'Southwest Desert',
    lat: 33.45,
    lon: -112.07,
    climateTag: 'Arid Solar Hub',
    peakIrradianceWm2: 1020,
    meanWindMs: 5.8,
    ambientTempC: 34,
    defaultTimeOfDay: 13.5,
    defaultWeather: 'clear',
    gridCarbonGPerKwh: 320,
    tariffUSDPerMWh: 92,
    pvSoilingPct: 4.2,
    monthlySolar: [0.76, 0.88, 1.04, 1.18, 1.28, 1.32, 1.24, 1.18, 1.10, 0.96, 0.80, 0.72],
    monthlyWind: [0.85, 0.92, 1.08, 1.14, 1.10, 1.02, 0.98, 0.94, 0.88, 0.86, 0.82, 0.84],
    monthlyDemand: [0.76, 0.78, 0.84, 0.94, 1.12, 1.32, 1.42, 1.38, 1.20, 0.96, 0.80, 0.76],
  },
  {
    id: 'new-delhi',
    name: 'New Delhi',
    country: 'India',
    region: 'Indo-Gangetic Plain',
    lat: 28.61,
    lon: 77.21,
    climateTag: 'Semi-Arid Monsoon',
    peakIrradianceWm2: 960,
    meanWindMs: 6.4,
    ambientTempC: 31,
    defaultTimeOfDay: 11.5,
    defaultWeather: 'clear',
    gridCarbonGPerKwh: 680,
    tariffUSDPerMWh: 84,
    pvSoilingPct: 5.5,
    monthlySolar: [0.72, 0.86, 1.06, 1.20, 1.26, 1.10, 0.86, 0.84, 0.98, 0.96, 0.80, 0.68],
    monthlyWind: [0.78, 0.88, 1.00, 1.08, 1.18, 1.26, 1.12, 1.00, 0.86, 0.74, 0.72, 0.76],
    monthlyDemand: [0.86, 0.84, 0.92, 1.10, 1.28, 1.34, 1.26, 1.22, 1.12, 0.96, 0.84, 0.86],
  },
  {
    id: 'munich',
    name: 'Munich',
    country: 'Germany',
    region: 'Central Europe',
    lat: 48.14,
    lon: 11.58,
    climateTag: 'Temperate Continental',
    peakIrradianceWm2: 780,
    meanWindMs: 7.4,
    ambientTempC: 11,
    defaultTimeOfDay: 14.0,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 310,
    tariffUSDPerMWh: 158,
    pvSoilingPct: 1.6,
    monthlySolar: [0.36, 0.56, 0.86, 1.12, 1.28, 1.36, 1.38, 1.22, 0.96, 0.66, 0.40, 0.30],
    monthlyWind: [1.32, 1.22, 1.12, 0.96, 0.82, 0.76, 0.72, 0.76, 0.90, 1.08, 1.24, 1.34],
    monthlyDemand: [1.18, 1.14, 1.02, 0.92, 0.88, 0.88, 0.90, 0.88, 0.94, 1.02, 1.12, 1.20],
  },
  {
    id: 'edinburgh',
    name: 'Edinburgh',
    country: 'UK',
    region: 'North Sea Coast',
    lat: 55.95,
    lon: -3.19,
    climateTag: 'High-Wind Maritime',
    peakIrradianceWm2: 640,
    meanWindMs: 11.6,
    ambientTempC: 9,
    defaultTimeOfDay: 10.0,
    defaultWeather: 'overcast',
    gridCarbonGPerKwh: 145,
    tariffUSDPerMWh: 142,
    pvSoilingPct: 1.0,
    monthlySolar: [0.24, 0.46, 0.78, 1.12, 1.34, 1.40, 1.34, 1.14, 0.84, 0.52, 0.28, 0.18],
    monthlyWind: [1.38, 1.30, 1.18, 0.96, 0.82, 0.76, 0.72, 0.78, 0.96, 1.14, 1.28, 1.40],
    monthlyDemand: [1.26, 1.20, 1.08, 0.94, 0.84, 0.78, 0.78, 0.80, 0.88, 1.02, 1.16, 1.26],
  },
  {
    id: 'austin',
    name: 'Austin',
    country: 'USA',
    region: 'ERCOT South',
    lat: 30.27,
    lon: -97.74,
    climateTag: 'Hybrid Solar + Wind',
    peakIrradianceWm2: 940,
    meanWindMs: 8.9,
    ambientTempC: 24,
    defaultTimeOfDay: 16.5,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 365,
    tariffUSDPerMWh: 78,
    pvSoilingPct: 2.2,
    monthlySolar: [0.68, 0.80, 0.98, 1.10, 1.20, 1.28, 1.30, 1.24, 1.08, 0.92, 0.74, 0.64],
    monthlyWind: [1.10, 1.16, 1.22, 1.20, 1.08, 0.96, 0.82, 0.78, 0.84, 0.96, 1.06, 1.10],
    monthlyDemand: [0.88, 0.86, 0.88, 0.96, 1.12, 1.28, 1.36, 1.38, 1.18, 0.94, 0.84, 0.88],
  },
  {
    id: 'dubai',
    name: 'Dubai',
    country: 'UAE',
    region: 'Arabian Gulf',
    lat: 25.20,
    lon: 55.27,
    climateTag: 'Hyper-Arid Peak Cooling',
    peakIrradianceWm2: 1000,
    meanWindMs: 6.2,
    ambientTempC: 37,
    defaultTimeOfDay: 15.0,
    defaultWeather: 'clear',
    gridCarbonGPerKwh: 430,
    tariffUSDPerMWh: 88,
    pvSoilingPct: 6.2,
    monthlySolar: [0.76, 0.88, 1.02, 1.16, 1.26, 1.30, 1.28, 1.22, 1.12, 0.98, 0.82, 0.72],
    monthlyWind: [0.92, 0.96, 1.06, 1.04, 1.10, 1.14, 1.08, 1.02, 0.92, 0.86, 0.88, 0.92],
    monthlyDemand: [0.68, 0.70, 0.80, 0.96, 1.18, 1.32, 1.38, 1.40, 1.26, 1.06, 0.82, 0.70],
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    country: 'Japan',
    region: 'Kanto Grid (50 Hz)',
    lat: 35.68,
    lon: 139.65,
    climateTag: 'Humid Subtropical Urban',
    peakIrradianceWm2: 830,
    meanWindMs: 7.1,
    ambientTempC: 17,
    defaultTimeOfDay: 17.8,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 465,
    tariffUSDPerMWh: 146,
    pvSoilingPct: 1.9,
    monthlySolar: [0.74, 0.86, 0.98, 1.10, 1.16, 0.94, 1.02, 1.14, 0.92, 0.84, 0.76, 0.72],
    monthlyWind: [1.14, 1.18, 1.16, 1.06, 0.94, 0.86, 0.82, 0.86, 0.96, 1.02, 1.04, 1.12],
    monthlyDemand: [1.08, 1.06, 0.96, 0.86, 0.84, 0.98, 1.22, 1.26, 1.04, 0.88, 0.92, 1.04],
  },
  {
    id: 'reykjavik',
    name: 'Reykjavik',
    country: 'Iceland',
    region: 'North Atlantic',
    lat: 64.15,
    lon: -21.94,
    climateTag: 'Ultra-Low Carbon Hydro/Geo',
    peakIrradianceWm2: 490,
    meanWindMs: 12.8,
    ambientTempC: 5,
    defaultTimeOfDay: 19.2,
    defaultWeather: 'storm',
    gridCarbonGPerKwh: 22,
    tariffUSDPerMWh: 52,
    pvSoilingPct: 0.8,
    monthlySolar: [0.06, 0.24, 0.62, 1.06, 1.48, 1.66, 1.54, 1.16, 0.68, 0.28, 0.08, 0.02],
    monthlyWind: [1.34, 1.28, 1.18, 0.98, 0.84, 0.74, 0.70, 0.78, 0.96, 1.12, 1.26, 1.36],
    monthlyDemand: [1.12, 1.10, 1.04, 0.98, 0.92, 0.88, 0.88, 0.90, 0.96, 1.04, 1.08, 1.12],
  },
  {
    id: 'sao-paulo',
    name: 'São Paulo',
    country: 'Brazil',
    region: 'Southeast Hydro Grid',
    lat: -23.55,
    lon: -46.63,
    climateTag: 'Low-Carbon Tropical Highland',
    peakIrradianceWm2: 910,
    meanWindMs: 6.9,
    ambientTempC: 21,
    defaultTimeOfDay: 12.5,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 78,
    tariffUSDPerMWh: 96,
    pvSoilingPct: 2.0,
    monthlySolar: [1.14, 1.12, 1.04, 0.92, 0.84, 0.78, 0.82, 0.94, 1.02, 1.08, 1.12, 1.16],
    monthlyWind: [0.88, 0.86, 0.90, 0.94, 1.00, 1.04, 1.12, 1.18, 1.14, 1.06, 0.96, 0.90],
    monthlyDemand: [1.08, 1.10, 1.06, 0.98, 0.94, 0.92, 0.92, 0.94, 0.98, 1.02, 1.04, 1.06],
  },
  {
    id: 'perth',
    name: 'Perth',
    country: 'Australia',
    region: 'SWIS Coastal Grid',
    lat: -31.95,
    lon: 115.86,
    climateTag: 'Sunny Coastal Wind',
    peakIrradianceWm2: 990,
    meanWindMs: 9.8,
    ambientTempC: 22,
    defaultTimeOfDay: 15.5,
    defaultWeather: 'clear',
    gridCarbonGPerKwh: 410,
    tariffUSDPerMWh: 112,
    pvSoilingPct: 2.8,
    monthlySolar: [1.32, 1.24, 1.08, 0.88, 0.70, 0.62, 0.66, 0.80, 0.98, 1.14, 1.26, 1.34],
    monthlyWind: [1.18, 1.16, 1.08, 0.90, 0.82, 0.88, 0.92, 0.96, 1.02, 1.08, 1.14, 1.20],
    monthlyDemand: [1.18, 1.22, 1.08, 0.90, 0.86, 0.94, 0.98, 0.94, 0.88, 0.90, 1.02, 1.14],
  },
  {
    id: 'zurich',
    name: 'Zurich',
    country: 'Switzerland',
    region: 'Alpine Pumped-Hydro',
    lat: 47.37,
    lon: 8.54,
    climateTag: 'Alpine Clean Storage',
    peakIrradianceWm2: 790,
    meanWindMs: 6.1,
    ambientTempC: 10,
    defaultTimeOfDay: 8.2,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 38,
    tariffUSDPerMWh: 128,
    pvSoilingPct: 1.4,
    monthlySolar: [0.38, 0.58, 0.88, 1.12, 1.26, 1.34, 1.36, 1.20, 0.94, 0.64, 0.40, 0.30],
    monthlyWind: [1.24, 1.18, 1.10, 0.96, 0.86, 0.80, 0.78, 0.82, 0.94, 1.06, 1.18, 1.26],
    monthlyDemand: [1.16, 1.12, 1.02, 0.92, 0.88, 0.88, 0.92, 0.90, 0.96, 1.04, 1.12, 1.18],
  },
  {
    id: 'singapore',
    name: 'Singapore',
    country: 'Singapore',
    region: 'Equatorial Microgrid',
    lat: 1.35,
    lon: 103.82,
    climateTag: 'Equatorial Flat Solar',
    peakIrradianceWm2: 880,
    meanWindMs: 4.5,
    ambientTempC: 29,
    defaultTimeOfDay: 21.5,
    defaultWeather: 'partly-cloudy',
    gridCarbonGPerKwh: 408,
    tariffUSDPerMWh: 135,
    pvSoilingPct: 2.1,
    monthlySolar: [0.94, 1.06, 1.08, 1.02, 1.00, 0.98, 1.00, 1.00, 1.02, 0.98, 0.92, 0.90],
    monthlyWind: [1.16, 1.14, 0.96, 0.80, 0.84, 0.98, 1.08, 1.10, 0.96, 0.84, 0.96, 1.14],
    monthlyDemand: [0.96, 0.96, 1.00, 1.02, 1.04, 1.02, 1.02, 1.00, 1.00, 1.00, 0.98, 0.98],
  },
];

export function getCityPreset(id: string | null | undefined): CityPreset | null {
  if (!id) return null;
  return CITY_PRESETS.find((c) => c.id === id) ?? null;
}

/**
 * Returns realistic parameter overrides when applying a real-world city preset in the 3D Lab.
 */
export function getCityLabParamOverrides(
  city: CityPreset,
  systemId: SystemId,
  availableParamIds: string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  const has = (id: string) => availableParamIds.includes(id);

  if (has('irradiance')) out.irradiance = city.peakIrradianceWm2;
  if (has('dni')) out.dni = Math.round(city.peakIrradianceWm2 * 0.85);
  if (has('windSpeed')) out.windSpeed = city.meanWindMs;
  if (has('ambientTemp')) out.ambientTemp = city.ambientTempC;
  if (has('ambient')) out.ambient = city.ambientTempC;
  if (has('outsideTemp')) out.outsideTemp = city.ambientTempC;
  if (has('temp')) out.temp = city.ambientTempC;

  if (systemId === 'solar-pv' && has('soiling')) {
    out.soiling = city.pvSoilingPct;
  }
  return out;
}
