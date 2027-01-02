export interface ImportedHourlyProfile {
  fileName: string;
  rawRows: number;
  detectedColumns: string[];
  /** Normalized 8,760-hour multipliers (typically 0..1.25 for solar/wind, ~0.4..1.6 for demand) */
  solarFactor: Float32Array;
  windFactor: Float32Array;
  demandFactor: Float32Array;
  solarPeakRaw: number;
  windPeakRaw: number;
  demandPeakRaw: number;
  hasSolar: boolean;
  hasWind: boolean;
  hasDemand: boolean;
}

const HOURS_PER_YEAR = 8760;

function resampleTo8760(src: number[], fallback: number): { arr: Float32Array; peak: number } {
  const out = new Float32Array(HOURS_PER_YEAR);
  if (src.length === 0) {
    out.fill(fallback);
    return { arr: out, peak: fallback };
  }
  let peak = 0;
  for (let i = 0; i < src.length; i++) {
    if (Number.isFinite(src[i]) && src[i] > peak) peak = src[i];
  }
  const safePeak = peak > 1e-6 ? peak : 1;

  for (let h = 0; h < HOURS_PER_YEAR; h++) {
    // Repeat shorter profiles (e.g. 24h diurnal or 168h weekly) cyclically; full 8760h maps 1:1
    const raw = src[h % src.length];
    const clean = Number.isFinite(raw) && raw >= 0 ? raw : 0;
    out[h] = clean / safePeak;
  }
  return { arr: out, peak: safePeak };
}

/**
 * Parse a client-side CSV containing hourly (24h, 168h, or 8,760h) solar, wind, and/or demand series.
 */
export function parseHourlyProfileCsv(
  text: string,
  fileName: string,
): { ok: true; profile: ImportedHourlyProfile } | { ok: false; error: string } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 2) {
    return { ok: false, error: 'CSV must contain at least 2 numeric rows (or a header row plus data).' };
  }

  const splitRow = (line: string) => line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
  const firstCols = splitRow(lines[0]);
  const hasHeader = firstCols.some((c) => Number.isNaN(Number(c)) && c.length > 0);
  const dataLines = hasHeader ? lines.slice(1) : lines;

  if (dataLines.length < 2) {
    return { ok: false, error: 'No numeric data rows found after header.' };
  }

  let solarIdx = -1;
  let windIdx = -1;
  let demandIdx = -1;

  if (hasHeader) {
    firstCols.forEach((raw, idx) => {
      const h = raw.toLowerCase();
      if (solarIdx === -1 && /(solar|pv|irr|ghi|sun)/.test(h)) solarIdx = idx;
      else if (windIdx === -1 && /(wind|wtg|gust)/.test(h)) windIdx = idx;
      else if (demandIdx === -1 && /(demand|load|cons|usage)/.test(h)) demandIdx = idx;
    });
  }

  // Fallback positional mapping if headers didn't match names
  if (solarIdx === -1 && windIdx === -1 && demandIdx === -1) {
    const sampleCols = splitRow(dataLines[0]);
    const numericCols: number[] = [];
    sampleCols.forEach((c, i) => {
      if (c !== '' && !Number.isNaN(Number(c))) numericCols.push(i);
    });
    if (numericCols.length === 0) {
      return { ok: false, error: 'Could not detect any numeric columns in CSV.' };
    }
    if (numericCols.length === 1) {
      demandIdx = numericCols[0];
    } else if (numericCols.length === 2) {
      solarIdx = numericCols[0];
      demandIdx = numericCols[1];
    } else {
      // Skip likely hour index column if first column is strictly 0,1,2...
      const isIndexCol =
        numericCols.length >= 4 &&
        Number(splitRow(dataLines[0])[numericCols[0]]) <= 1 &&
        Number(splitRow(dataLines[1])[numericCols[0]]) === Number(splitRow(dataLines[0])[numericCols[0]]) + 1;
      const start = isIndexCol ? 1 : 0;
      solarIdx = numericCols[start] ?? -1;
      windIdx = numericCols[start + 1] ?? -1;
      demandIdx = numericCols[start + 2] ?? -1;
    }
  }

  const solarRaw: number[] = [];
  const windRaw: number[] = [];
  const demandRaw: number[] = [];

  for (let i = 0; i < Math.min(dataLines.length, HOURS_PER_YEAR); i++) {
    const cols = splitRow(dataLines[i]);
    if (solarIdx >= 0) solarRaw.push(Number(cols[solarIdx]));
    if (windIdx >= 0) windRaw.push(Number(cols[windIdx]));
    if (demandIdx >= 0) demandRaw.push(Number(cols[demandIdx]));
  }

  const sol = resampleTo8760(solarRaw, 0);
  const wnd = resampleTo8760(windRaw, 0);
  const dem = resampleTo8760(demandRaw, 0.72);

  // Scale normalized demand slightly so mean ~0.95..1.0 matches rated network load
  if (demandRaw.length > 0) {
    let sum = 0;
    for (let i = 0; i < HOURS_PER_YEAR; i++) sum += dem.arr[i];
    const mean = sum / HOURS_PER_YEAR;
    const scale = mean > 0.05 ? 0.96 / mean : 1;
    for (let i = 0; i < HOURS_PER_YEAR; i++) {
      dem.arr[i] = Math.min(1.8, dem.arr[i] * scale);
    }
  }

  const detectedColumns: string[] = [];
  if (solarIdx >= 0) detectedColumns.push(`Solar (${hasHeader ? firstCols[solarIdx] : `col ${solarIdx + 1}`})`);
  if (windIdx >= 0) detectedColumns.push(`Wind (${hasHeader ? firstCols[windIdx] : `col ${windIdx + 1}`})`);
  if (demandIdx >= 0) detectedColumns.push(`Demand (${hasHeader ? firstCols[demandIdx] : `col ${demandIdx + 1}`})`);

  return {
    ok: true,
    profile: {
      fileName,
      rawRows: Math.min(dataLines.length, HOURS_PER_YEAR),
      detectedColumns,
      solarFactor: sol.arr,
      windFactor: wnd.arr,
      demandFactor: dem.arr,
      solarPeakRaw: sol.peak,
      windPeakRaw: wnd.peak,
      demandPeakRaw: dem.peak,
      hasSolar: solarIdx >= 0,
      hasWind: windIdx >= 0,
      hasDemand: demandIdx >= 0,
    },
  };
}

/**
 * Generates a realistic 24-hour starter CSV template users can download, edit, or re-upload.
 */
export function generateSampleHourlyCsv(): string {
  const rows = ['hour,solar_pu,wind_pu,demand_MW'];
  for (let h = 0; h < 24; h++) {
    const sol = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    const wnd = 0.55 + 0.35 * Math.sin(((h + 4) / 24) * Math.PI * 2);
    const dem =
      68 +
      22 * Math.exp(-Math.pow((h - 9) / 3.5, 2)) +
      36 * Math.exp(-Math.pow((h - 19) / 3.2, 2));
    rows.push(`${h},${sol.toFixed(3)},${Math.max(0.1, wnd).toFixed(3)},${dem.toFixed(1)}`);
  }
  return rows.join('\n');
}
