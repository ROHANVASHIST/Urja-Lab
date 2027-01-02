import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import { useMemo } from 'react';
import { AutoSizeSuggestion, DispatchSimulationResult } from '../physics/builderDispatch';
import { BuilderNetworkResult, PORT_TYPE_META } from '../physics/builderEngine';
import { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';
import {
  DEFAULT_ECON_ASSUMPTIONS,
  DEFAULT_MONTE_CARLO_CONFIG,
  EconomicAssumptions,
  MonteCarloResult,
  NetworkEconomicsResult,
  runMonteCarloSimulation,
} from '../physics/technoEconomics';

interface BuilderReportModalProps {
  name: string;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  network: BuilderNetworkResult;
  simulation: DispatchSimulationResult;
  economics?: NetworkEconomicsResult;
  assumptions?: EconomicAssumptions;
  suggestions: AutoSizeSuggestion[];
  onClose: () => void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDispatchSvg(simulation: DispatchSimulationResult): string {
  const W = 560;
  const H = 155;
  const PL = 42;
  const PR = 38;
  const PT = 14;
  const PB = 24;
  const iW = W - PL - PR;
  const iH = H - PT - PB;
  const maxMW = Math.max(
    1,
    ...simulation.hourly.map((d) =>
      Math.max(d.totalGenMW + d.storageDischargeMW + d.gridImportMW, d.demandMW + d.storageChargeMW),
    ),
  );
  const xOf = (h: number) => PL + (h / 23) * iW;
  const yOf = (mw: number) => PT + iH - (mw / maxMW) * iH;
  const ySoc = (pct: number) => PT + iH - (pct / 100) * iH;

  const line = (vals: number[], yf: (v: number) => number) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yf(v).toFixed(1)}`).join(' ');

  const genPath = line(simulation.hourly.map((d) => d.totalGenMW), yOf);
  const demPath = line(simulation.hourly.map((d) => d.demandMW), yOf);
  const socPath = line(simulation.hourly.map((d) => d.storageSocPct), ySoc);
  const genArea = `${genPath} L ${xOf(23).toFixed(1)} ${(PT + iH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(PT + iH).toFixed(1)} Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
    <line x1="${PL}" y1="${PT + iH}" x2="${W - PR}" y2="${PT + iH}" stroke="#cbd5e1" stroke-width="1"/>
    <line x1="${PL}" y1="${PT + iH / 2}" x2="${W - PR}" y2="${PT + iH / 2}" stroke="#e2e8f0" stroke-dasharray="3 3"/>
    <line x1="${PL}" y1="${PT}" x2="${W - PR}" y2="${PT}" stroke="#f1f5f9"/>
    <path d="${genArea}" fill="#1d4ed8" fill-opacity="0.12"/>
    <path d="${genPath}" fill="none" stroke="#1d4ed8" stroke-width="2"/>
    <path d="${demPath}" fill="none" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="4 3"/>
    ${simulation.hasStorage ? `<path d="${socPath}" fill="none" stroke="#0d9488" stroke-width="1.8"/>` : ''}
    ${[0, 6, 12, 18, 23].map((h) => `<text x="${xOf(h).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="9">${String(h).padStart(2, '0')}h</text>`).join('')}
    <text x="${PL - 5}" y="${PT + 4}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8.5">${maxMW.toFixed(0)} MW</text>
    <text x="${PL - 5}" y="${PT + iH}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8.5">0</text>
    ${simulation.hasStorage ? `<text x="${W - PR + 5}" y="${PT + 4}" text-anchor="start" fill="#0d9488" font-family="monospace" font-size="8.5">100%</text>` : ''}
  </svg>`;
}

function buildCarbonLcoeSvg(economics: NetworkEconomicsResult): string {
  const W = 560;
  const H = 155;
  const PL = 46;
  const PR = 18;
  const PT = 14;
  const PB = 24;
  const iW = W - PL - PR;
  const iH = H - PT - PB;
  const maxLcoe = Math.max(
    120,
    ...economics.carbonSweep.map((p) => Math.max(p.buildLcoe, p.fossilLcoe)),
  );
  const xOf = (price: number) => PL + (price / 250) * iW;
  const yOf = (v: number) => PT + iH - (Math.min(maxLcoe, Math.max(0, v)) / maxLcoe) * iH;

  const bPath = economics.carbonSweep
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.price).toFixed(1)} ${yOf(p.buildLcoe).toFixed(1)}`)
    .join(' ');
  const fPath = economics.carbonSweep
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.price).toFixed(1)} ${yOf(p.fossilLcoe).toFixed(1)}`)
    .join(' ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
    ${[0, 0.5, 1]
      .map((r) => {
        const y = PT + iH * r;
        const val = maxLcoe * (1 - r);
        return `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="#e2e8f0"/><text x="${PL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8.5">$${val.toFixed(0)}</text>`;
      })
      .join('')}
    <path d="${fPath}" fill="none" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="5 3"/>
    <path d="${bPath}" fill="none" stroke="#1d4ed8" stroke-width="2.2"/>
    ${[0, 50, 100, 150, 200, 250]
      .map((c) => `<text x="${xOf(c).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="9">$${c}/t</text>`)
      .join('')}
  </svg>`;
}

function buildCashflowSvg(economics: NetworkEconomicsResult): string {
  const W = 560;
  const H = 160;
  const PL = 46;
  const PR = 18;
  const PT = 14;
  const PB = 24;
  const iW = W - PL - PR;
  const iH = H - PT - PB;
  const annual = economics.cashflow20Yr.annual;
  const maxAbs = Math.max(
    1,
    ...annual.map((r) => Math.max(Math.abs(r.cfadsMUSD), Math.abs(r.debtServiceMUSD), Math.abs(r.netEquityCashMUSD))),
  );
  const bw = (iW / annual.length) * 0.68;
  const stepX = iW / annual.length;
  const yBase = PT + iH;
  const yOf = (v: number) => yBase - (Math.max(0, v) / maxAbs) * iH;

  const bars = annual
    .map((r, i) => {
      const x = PL + i * stepX + (stepX - bw) / 2;
      const cfH = (Math.max(0, r.cfadsMUSD) / maxAbs) * iH;
      const dsH = (Math.max(0, r.debtServiceMUSD) / maxAbs) * iH;
      return `<rect x="${x.toFixed(1)}" y="${yOf(r.cfadsMUSD).toFixed(1)}" width="${bw.toFixed(1)}" height="${cfH.toFixed(1)}" fill="#0d9488" fill-opacity="0.72" rx="1"/>
              <rect x="${(x + bw * 0.18).toFixed(1)}" y="${yOf(r.debtServiceMUSD).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${dsH.toFixed(1)}" fill="#1e293b" fill-opacity="0.48" rx="1"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
    <line x1="${PL}" y1="${yBase}" x2="${W - PR}" y2="${yBase}" stroke="#cbd5e1"/>
    <text x="${PL - 6}" y="${PT + 4}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8.5">$${maxAbs.toFixed(1)}M</text>
    <text x="${PL - 6}" y="${yBase}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8.5">$0</text>
    ${bars}
    ${[1, 5, 10, 15, 20]
      .map((yr) => `<text x="${(PL + (yr - 0.5) * stepX).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="8.5">Y${yr}</text>`)
      .join('')}
  </svg>`;
}

function buildMcHistogramSvg(mc: MonteCarloResult): string {
  const W = 275;
  const H = 140;
  const PL = 28;
  const PR = 12;
  const PT = 14;
  const PB = 22;
  const iW = W - PL - PR;
  const iH = H - PT - PB;
  const bins = mc.npv.histogram;
  const maxC = Math.max(1, ...bins.map((b) => b.count));
  const bw = iW / bins.length;
  const span = Math.max(1e-3, mc.npv.max - mc.npv.min);
  const xZero = PL + ((0 - mc.npv.min) / span) * iW;

  const bars = bins
    .map((b, i) => {
      const h = (b.count / maxC) * iH;
      const color = b.mid >= 0 ? '#0d9488' : '#ea580c';
      return `<rect x="${(PL + i * bw + 0.6).toFixed(1)}" y="${(PT + iH - h).toFixed(1)}" width="${Math.max(1, bw - 1.2).toFixed(1)}" height="${h.toFixed(1)}" fill="${color}" fill-opacity="0.82"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
    <line x1="${PL}" y1="${PT + iH}" x2="${W - PR}" y2="${PT + iH}" stroke="#cbd5e1"/>
    ${bars}
    ${xZero >= PL && xZero <= W - PR ? `<line x1="${xZero.toFixed(1)}" x2="${xZero.toFixed(1)}" y1="${PT}" y2="${PT + iH}" stroke="#0f172a" stroke-dasharray="3 2" stroke-width="1"/>` : ''}
    <text x="${PL}" y="${H - 6}" fill="#64748b" font-family="monospace" font-size="8">$${mc.npv.min.toFixed(0)}M</text>
    <text x="${W - PR}" y="${H - 6}" text-anchor="end" fill="#64748b" font-family="monospace" font-size="8">$${mc.npv.max.toFixed(0)}M</text>
  </svg>`;
}

function buildTornadoSvg(mc: MonteCarloResult, baseNpv: number): string {
  const W = 275;
  const H = 140;
  const PL = 104;
  const PR = 14;
  const PT = 14;
  const iW = W - PL - PR;
  const rowH = 30;

  let loAll = baseNpv;
  let hiAll = baseNpv;
  for (const d of mc.drivers) {
    loAll = Math.min(loAll, d.lowNpvMUSD, d.highNpvMUSD);
    hiAll = Math.max(hiAll, d.lowNpvMUSD, d.highNpvMUSD);
  }
  const span = Math.max(1, hiAll - loAll);
  const xOf = (v: number) => PL + ((v - loAll) / span) * iW;
  const xBase = xOf(baseNpv);

  const rows = mc.drivers
    .map((d, idx) => {
      const y = PT + idx * rowH + 6;
      const xLo = xOf(Math.min(d.lowNpvMUSD, d.highNpvMUSD));
      const xHi = xOf(Math.max(d.lowNpvMUSD, d.highNpvMUSD));
      const negW = Math.max(0, xBase - xLo);
      const posW = Math.max(0, xHi - xBase);
      const shortLabel = d.key === 'capex' ? 'CapEx ±1σ' : d.key === 'resource' ? 'Resource ±1σ' : 'Tariff ±1σ';
      return `<text x="${PL - 6}" y="${y + 11}" text-anchor="end" fill="#334155" font-family="sans-serif" font-size="9" font-weight="600">${shortLabel}</text>
              <rect x="${xLo.toFixed(1)}" y="${y}" width="${negW.toFixed(1)}" height="14" fill="#ea580c" rx="1"/>
              <rect x="${xBase.toFixed(1)}" y="${y}" width="${posW.toFixed(1)}" height="14" fill="#0d9488" rx="1"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
    ${rows}
    <line x1="${xBase.toFixed(1)}" x2="${xBase.toFixed(1)}" y1="${PT}" y2="${PT + mc.drivers.length * rowH}" stroke="#0f172a" stroke-width="1.2"/>
    <text x="${xBase.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#475569" font-family="monospace" font-size="8">Base $${baseNpv.toFixed(1)}M</text>
  </svg>`;
}

export function BuilderReportModal({
  name,
  nodes,
  edges,
  network,
  simulation,
  economics,
  assumptions,
  suggestions,
  onClose,
}: BuilderReportModalProps) {
  const generatedAt = new Date().toLocaleString();

  // Compute compact deterministic Monte Carlo distribution for bankable report charts
  const mcReport = useMemo(() => {
    if (!economics) return null;
    return runMonteCarloSimulation(
      economics,
      assumptions ?? DEFAULT_ECON_ASSUMPTIONS,
      { ...DEFAULT_MONTE_CARLO_CONFIG, trials: 500 },
    );
  }, [assumptions, economics]);

  // First-law 24h energy conservation proof metrics
  const conservation = useMemo(() => {
    let supplyMWh = 0;
    let demandSideMWh = 0;
    let storageChgMWh = 0;
    let storageDisMWh = 0;
    for (const h of simulation.hourly) {
      supplyMWh += h.totalGenMW + h.storageDischargeMW + h.gridImportMW;
      demandSideMWh += h.demandMW + h.storageChargeMW + h.curtailedMW;
      storageChgMWh += h.storageChargeMW;
      storageDisMWh += h.storageDischargeMW;
    }
    const residualMWh = Math.abs(supplyMWh - demandSideMWh);
    const residualPct = supplyMWh > 0.01 ? (residualMWh / supplyMWh) * 100 : 0;
    const verified = residualPct <= 0.5;
    const rtePct = storageChgMWh > 0.1 ? (storageDisMWh / storageChgMWh) * 100 : null;
    return { supplyMWh, demandSideMWh, residualMWh, residualPct, verified, rtePct };
  }, [simulation.hourly]);

  // Industry LCOE benchmarks ($/MWh) for executive comparison
  const benchmarks = useMemo(() => {
    const buildLcoe = economics?.lcoeWithCarbonUSDPerMWh ?? 0;
    return [
      { label: 'This Build (+CO₂)', value: buildLcoe, color: '#1d4ed8', highlight: true },
      { label: 'Utility Solar PV', value: 48, color: '#d97706', highlight: false },
      { label: 'Onshore Wind', value: 44, color: '#0284c7', highlight: false },
      { label: 'Solar + 4h Storage', value: 86, color: '#0d9488', highlight: false },
      { label: 'CCGT Gas (+$50/t)', value: economics?.fossilBaselineLcoeUSDPerMWh ?? 113, color: '#64748b', highlight: false },
    ];
  }, [economics]);
  const maxBench = Math.max(120, ...benchmarks.map((b) => b.value));

  const dispatchSvg = useMemo(() => buildDispatchSvg(simulation), [simulation]);
  const carbonSvg = useMemo(() => (economics ? buildCarbonLcoeSvg(economics) : ''), [economics]);
  const cashflowSvg = useMemo(() => (economics ? buildCashflowSvg(economics) : ''), [economics]);
  const mcHistSvg = useMemo(() => (mcReport ? buildMcHistogramSvg(mcReport) : ''), [mcReport]);
  const tornadoSvg = useMemo(
    () =>
      mcReport && economics
        ? buildTornadoSvg(mcReport, economics.cashflow20Yr.equityNpv20YrMUSD)
        : '',
    [economics, mcReport],
  );

  const handleDownloadHtml = () => {
    const blockRows = nodes
      .map((n) => {
        const nr = network.nodeResults[n.id];
        return `<tr><td>${escapeHtml(n.label)}</td><td style="font-family:monospace">${escapeHtml(n.systemId)}</td><td>${nr?.faultMode ?? 'nominal'}</td><td style="font-family:monospace">${escapeHtml(nr?.primaryValue ?? '—')}</td><td style="text-align:right;font-family:monospace">${(nr?.effectivePowerMW ?? 0).toFixed(2)} MW</td><td style="text-align:right;font-family:monospace">${(nr?.sankeyLoss ?? 0).toFixed(2)} MW</td></tr>`;
      })
      .join('');

    const edgeRows = edges
      .map((e) => {
        const er = network.edgeResults[e.id];
        const src = nodes.find((n) => n.id === e.fromNodeId)?.label ?? e.fromNodeId;
        const dst = nodes.find((n) => n.id === e.toNodeId)?.label ?? e.toNodeId;
        return `<tr><td>${escapeHtml(src)} (${escapeHtml(e.fromPortId)})</td><td>${escapeHtml(dst)} (${escapeHtml(e.toPortId)})</td><td>${PORT_TYPE_META[e.portType].label}</td><td style="text-align:right;font-family:monospace">${(er?.transferMagnitude ?? 0).toFixed(2)} ${escapeHtml(er?.unitLabel ?? '')}</td><td style="text-align:right;font-family:monospace">${er?.utilizationPct ?? 0}% (${er?.health ?? 'nominal'})</td></tr>`;
      })
      .join('');

    const benchRows = benchmarks
      .map(
        (b) =>
          `<div style="display:flex;align-items:center;gap:10px;margin:6px 0;font-size:11px"><div style="width:140px;font-weight:${b.highlight ? '700' : '500'}">${escapeHtml(b.label)}</div><div style="flex:1;background:#f1f5f9;height:12px;border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, (b.value / maxBench) * 100).toFixed(1)}%;height:100%;background:${b.color}"></div></div><div style="width:68px;text-align:right;font-family:monospace;font-weight:700">$${b.value.toFixed(0)}/MWh</div></div>`,
      )
      .join('');

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Urja Lab Bankable Report - ${escapeHtml(name)}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;margin:28px;line-height:1.45;background:#fff}
  h1{font-size:22px;margin:0}h2{font-size:14px;margin:22px 0 8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px;text-transform:uppercase;letter-spacing:.04em;color:#1e293b}
  .meta{color:#64748b;font-size:12px;margin-top:4px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .card{border:1px solid #e2e8f0;border-radius:6px;padding:10px;background:#f8fafc;break-inside:avoid}
  .box{border:1px solid #e2e8f0;border-radius:6px;padding:12px;margin-top:10px;break-inside:avoid}
  .k{font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}.v{font-size:16px;font-weight:700;font-family:monospace;margin-top:2px}
  .seal{border:2px solid ${conservation.verified ? '#0f766e' : '#b45309'};background:${conservation.verified ? '#f0fdfa' : '#fffbeb'};border-radius:8px;padding:12px;display:flex;justify-content:space-between;align-items:center;margin-top:16px;break-inside:avoid}
  table{width:100%;border-collapse:collapse;font-size:11.5px;break-inside:avoid}th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}th{background:#f1f5f9;font-size:10.5px}
  @media print{body{margin:12mm}}
</style></head>
<body>
  <div style="border-bottom:2px solid #0f172a;padding-bottom:10px">
    <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1d4ed8">Urja Lab · Bankable Engineering &amp; Financial Report</div>
    <h1>${escapeHtml(name)}</h1>
    <div class="meta">Profile: <strong>${escapeHtml(simulation.profile.label)}</strong> · Generated: ${escapeHtml(generatedAt)}</div>
  </div>
  <div class="grid">
    <div class="card"><div class="k">Blocks / Links</div><div class="v">${network.totalBlocks} / ${network.totalEdges}</div></div>
    <div class="card"><div class="k">24h Self-Sufficiency</div><div class="v">${simulation.selfSufficiencyPct.toFixed(1)}%</div></div>
    <div class="card"><div class="k">LCOE (+Carbon)</div><div class="v" style="color:#1d4ed8">${economics ? `$${economics.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh` : '—'}</div></div>
    <div class="card"><div class="k">Equity IRR / DSCR</div><div class="v" style="color:#0f766e">${economics?.cashflow20Yr.equityIrrAnnualPct != null ? `${economics.cashflow20Yr.equityIrrAnnualPct.toFixed(1)}%` : 'N/A'} · ${economics?.cashflow20Yr.minDscr != null ? `${economics.cashflow20Yr.minDscr.toFixed(2)}×` : '—'}</div></div>
  </div>
  ${economics ? `<div class="box"><strong>LCOE Industry Benchmark Comparison</strong>${benchRows}</div>` : ''}
  <div class="two">
    <div class="box"><strong>24-Hour Dispatch &amp; Storage SOC Profile</strong>${dispatchSvg}</div>
    ${economics ? `<div class="box"><strong>Carbon Price vs. LCOE Crossover</strong>${carbonSvg}</div>` : ''}
  </div>
  ${economics && mcReport ? `<div class="box"><strong>20-Year CFADS vs. Debt Service</strong>${cashflowSvg}</div>
  <div class="two">
    <div class="box"><strong>Monte Carlo NPV Distribution (${mcReport.trials} trials · P[NPV≥0]=${mcReport.probPositiveNpvPct.toFixed(0)}%)</strong>${mcHistSvg}</div>
    <div class="box"><strong>Risk Driver Tornado (±1σ Swing on NPV)</strong>${tornadoSvg}</div>
  </div>` : ''}
  <div class="seal">
    <div>
      <div style="font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${conservation.verified ? '#0f766e' : '#b45309'}">First-Law Conservation Proof Seal</div>
      <div style="font-size:12px;margin-top:2px">24h Supply <strong>${conservation.supplyMWh.toFixed(2)} MWh</strong> = Demand + Storage + Curtailment <strong>${conservation.demandSideMWh.toFixed(2)} MWh</strong> · Residual <strong>${conservation.residualPct.toFixed(4)}%</strong></div>
    </div>
    <div style="font-family:monospace;font-size:12px;font-weight:800;padding:4px 10px;border:1.5px solid ${conservation.verified ? '#0f766e' : '#b45309'};border-radius:4px;color:${conservation.verified ? '#0f766e' : '#b45309'}">${conservation.verified ? 'VERIFIED PASS' : 'CHECK BALANCE'}</div>
  </div>
  <h2>System Blocks (${nodes.length})</h2><table><thead><tr><th>Label</th><th>System</th><th>State</th><th>Primary Output</th><th style="text-align:right">Effective MW</th><th style="text-align:right">Losses</th></tr></thead><tbody>${blockRows}</tbody></table>
  <h2>Typed Port Connections (${edges.length})</h2><table><thead><tr><th>Source</th><th>Destination</th><th>Carrier</th><th style="text-align:right">Transfer</th><th style="text-align:right">Utilization</th></tr></thead><tbody>${edgeRows}</tbody></table>
  ${suggestions.length > 0 ? `<h2>Auto-Sizing Recommendations</h2><ul style="font-size:11.5px">${suggestions.map((s) => `<li><strong>${escapeHtml(s.nodeLabel)}</strong>: ${escapeHtml(s.paramLabel)} ${s.currentValue} → ${s.suggestedValue} ${escapeHtml(s.unit)} — ${escapeHtml(s.reason)}</li>`).join('')}</ul>` : ''}
</body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
    link.download = `urja-lab-bankable-report-${slug}.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bankable Engineering & Financial Summary Report"
    >
      <div className="urja-print-root flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        <header className="urja-no-print flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Bankable Engineering &amp; Financial Report
            </h2>
            <p className="text-[11px] text-slate-500">
              Includes vector SVG dispatch, cashflow, Monte Carlo tornado charts, LCOE benchmarks &amp; conservation proof seal.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              HTML + SVGs
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Close report"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="lab-scroll flex-1 overflow-y-auto p-6 space-y-5">
          {/* Header Banner */}
          <div className="border-b-2 border-slate-900 pb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-blue-700">
                Urja Lab · Executive Engineering &amp; Finance Brief
              </div>
              <h1 className="mt-1 text-xl font-bold text-slate-900">{name}</h1>
              <div className="mt-1 text-xs text-slate-500">
                Profile: <strong className="text-slate-800">{simulation.profile.label}</strong> · Generated {generatedAt}
              </div>
            </div>
            <div className="text-right font-mono text-[10.5px] text-slate-500">
              {network.totalBlocks} Blocks · {network.totalEdges} Links · {network.efficiencyPct.toFixed(1)}% Avg η
            </div>
          </div>

          {/* Executive Dashboard KPIs */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Equity IRR</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-700">
                {economics?.cashflow20Yr.equityIrrAnnualPct != null
                  ? `${economics.cashflow20Yr.equityIrrAnnualPct.toFixed(1)}%`
                  : 'N/A'}
              </div>
              <div className="text-[10px] text-slate-500">
                Payback {economics ? (economics.simplePaybackYr >= 50 ? '50+ yr' : `${economics.simplePaybackYr.toFixed(1)} yr`) : '—'}
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">20-Yr Equity NPV</div>
              <div className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${(economics?.cashflow20Yr.equityNpv20YrMUSD ?? 0) >= 0 ? 'text-teal-700' : 'text-orange-700'}`}>
                {economics
                  ? `${economics.cashflow20Yr.equityNpv20YrMUSD >= 0 ? '+' : ''}$${economics.cashflow20Yr.equityNpv20YrMUSD.toFixed(1)}M`
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                CapEx ${economics ? economics.totalCapexMUSD.toFixed(1) : '—'}M
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">LCOE (+Carbon)</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
                {economics ? `$${economics.lcoeWithCarbonUSDPerMWh.toFixed(0)}` : '—'}
                <span className="ml-1 text-[10px] font-normal text-slate-500">/MWh</span>
              </div>
              <div className="text-[10px] text-slate-500">
                Base ${economics ? economics.lcoeBaseUSDPerMWh.toFixed(0) : '—'}/MWh
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Min / Avg DSCR</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-teal-700">
                {economics?.cashflow20Yr.minDscr != null ? `${economics.cashflow20Yr.minDscr.toFixed(2)}×` : '—'}
                <span className="ml-1 text-xs font-normal text-slate-500">
                  / {economics?.cashflow20Yr.avgDscr != null ? `${economics.cashflow20Yr.avgDscr.toFixed(2)}×` : '—'}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">
                24h Reliability {simulation.reliabilityPct.toFixed(0)}%
              </div>
            </div>
          </div>

          {/* LCOE Benchmark Comparisons */}
          {economics && (
            <div className="rounded-md border border-slate-200 bg-white p-3.5 break-inside-avoid">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  LCOE Benchmark Comparison ($/MWh)
                </h3>
                <span className="font-mono text-[10px] text-slate-500">
                  Abated {(economics.abatedCo2TonsYr / 1000).toFixed(1)} ktCO₂/yr
                </span>
              </div>
              <div className="space-y-2">
                {benchmarks.map((b) => (
                  <div key={b.label} className="flex items-center gap-3 text-[11px]">
                    <span className={`w-36 shrink-0 truncate ${b.highlight ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                      {b.label}
                    </span>
                    <div className="h-3 flex-1 rounded-sm bg-slate-100 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.min(100, (b.value / maxBench) * 100)}%`,
                          backgroundColor: b.color,
                        }}
                      />
                    </div>
                    <span className="w-16 shrink-0 text-right font-mono font-semibold tabular-nums text-slate-900">
                      ${b.value.toFixed(0)}/MWh
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Vector SVG Charts: 24h Dispatch + Carbon Crossover */}
          <div className="grid gap-3 md:grid-cols-2 break-inside-avoid">
            <div className="rounded-md border border-slate-200 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-800">24h Dispatch &amp; Storage SOC</span>
                <span className="font-mono text-[10px] text-slate-500">
                  Self-Suff. {simulation.selfSufficiencyPct.toFixed(0)}%
                </span>
              </div>
              <div dangerouslySetInnerHTML={{ __html: dispatchSvg }} />
            </div>
            {economics && (
              <div className="rounded-md border border-slate-200 p-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800">Carbon Price vs. LCOE</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {simulation.avgCo2GPerKwh} gCO₂/kWh
                  </span>
                </div>
                <div dangerouslySetInnerHTML={{ __html: carbonSvg }} />
              </div>
            )}
          </div>

          {/* 20-Yr Cashflow + Monte Carlo Histogram & Tornado Risk Charts */}
          {economics && mcReport && (
            <div className="space-y-3 break-inside-avoid">
              <div className="rounded-md border border-slate-200 p-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800">20-Year CFADS vs. Debt Service</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Equity ${economics.cashflow20Yr.equityInvestmentMUSD.toFixed(1)}M · Debt ${economics.cashflow20Yr.debtPrincipalTotalMUSD.toFixed(1)}M
                  </span>
                </div>
                <div dangerouslySetInnerHTML={{ __html: cashflowSvg }} />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-slate-200 p-3">
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-800">Monte Carlo NPV ({mcReport.trials} trials)</span>
                    <span className="font-mono text-[10px] text-teal-700">
                      P[NPV≥0] {mcReport.probPositiveNpvPct.toFixed(0)}%
                    </span>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: mcHistSvg }} />
                  <div className="mt-1 flex justify-between font-mono text-[9.5px] text-slate-500 tabular-nums">
                    <span>P10 ${mcReport.npv.p10.toFixed(1)}M</span>
                    <span>P50 ${mcReport.npv.p50.toFixed(1)}M</span>
                    <span>P90 ${mcReport.npv.p90.toFixed(1)}M</span>
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 p-3">
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-800">Risk Driver Tornado (±1σ Swing)</span>
                    <span className="font-mono text-[10px] text-slate-500">VaR₉₅ ${mcReport.var95DownsideMUSD.toFixed(1)}M</span>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: tornadoSvg }} />
                </div>
              </div>
            </div>
          )}

          {/* First-Law Conservation Proof Seal */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 p-3.5 break-inside-avoid ${
              conservation.verified
                ? 'border-teal-700 bg-teal-50/70'
                : 'border-amber-600 bg-amber-50/70'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  conservation.verified ? 'text-teal-700' : 'text-amber-700'
                }`}
              />
              <div>
                <div
                  className={`text-[10.5px] font-bold uppercase tracking-wider ${
                    conservation.verified ? 'text-teal-800' : 'text-amber-800'
                  }`}
                >
                  First-Law Energy Conservation Proof Seal
                </div>
                <div className="mt-0.5 text-xs text-slate-800 font-mono tabular-nums">
                  Supply {conservation.supplyMWh.toFixed(2)} MWh = Served + Storage + Curtail {conservation.demandSideMWh.toFixed(2)} MWh · Residual {conservation.residualPct.toFixed(4)}%
                  {conservation.rtePct !== null ? ` · Storage RTE ${conservation.rtePct.toFixed(1)}%` : ''}
                </div>
              </div>
            </div>
            <div
              className={`rounded border-2 px-3 py-1 font-mono text-xs font-extrabold tracking-wide ${
                conservation.verified
                  ? 'border-teal-700 text-teal-800 bg-white'
                  : 'border-amber-700 text-amber-800 bg-white'
              }`}
            >
              {conservation.verified ? 'VERIFIED PASS' : 'CHECK BALANCE'}
            </div>
          </div>

          {/* Blocks Inventory Table */}
          <div className="break-inside-avoid">
            <h3 className="mb-1.5 text-xs font-semibold text-slate-800">
              System Blocks ({nodes.length})
            </h3>
            <table className="w-full border-collapse border border-slate-200 text-left text-[11px]">
              <thead className="bg-slate-50 text-[10px] font-semibold text-slate-600">
                <tr>
                  <th className="border border-slate-200 px-2.5 py-1.5">Block Label</th>
                  <th className="border border-slate-200 px-2.5 py-1.5">Model</th>
                  <th className="border border-slate-200 px-2.5 py-1.5">State</th>
                  <th className="border border-slate-200 px-2.5 py-1.5">Primary Metric</th>
                  <th className="border border-slate-200 px-2.5 py-1.5 text-right">Losses</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((n) => {
                  const nr = network.nodeResults[n.id];
                  return (
                    <tr key={n.id}>
                      <td className="border border-slate-200 px-2.5 py-1.5 font-medium">{n.label}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-[10px]">{n.systemId}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 capitalize">{nr?.faultMode ?? 'nominal'}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 font-mono">{nr?.primaryValue ?? '—'}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right font-mono">
                        {(nr?.sankeyLoss ?? 0).toFixed(2)} MW
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {suggestions.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 break-inside-avoid">
              <h3 className="text-xs font-semibold text-amber-900">
                Auto-Sizing Recommendations ({suggestions.length})
              </h3>
              <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-amber-950">
                {suggestions.map((s) => (
                  <li key={s.id}>
                    <strong>{s.nodeLabel}</strong> ({s.paramLabel}: {s.currentValue} → {s.suggestedValue} {s.unit}) — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
