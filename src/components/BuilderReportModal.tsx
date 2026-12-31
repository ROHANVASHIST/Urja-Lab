import { Download, Printer, X } from 'lucide-react';
import { AutoSizeSuggestion, DispatchSimulationResult } from '../physics/builderDispatch';
import { BuilderNetworkResult, PORT_TYPE_META } from '../physics/builderEngine';
import { BuilderEdgeRecord, BuilderNodeRecord } from '../physics/storage';
import { NetworkEconomicsResult } from '../physics/technoEconomics';

interface BuilderReportModalProps {
  name: string;
  nodes: BuilderNodeRecord[];
  edges: BuilderEdgeRecord[];
  network: BuilderNetworkResult;
  simulation: DispatchSimulationResult;
  economics?: NetworkEconomicsResult;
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

export function BuilderReportModal({
  name,
  nodes,
  edges,
  network,
  simulation,
  economics,
  suggestions,
  onClose,
}: BuilderReportModalProps) {
  const generatedAt = new Date().toLocaleString();

  const handleDownloadHtml = () => {
    const blockRows = nodes
      .map((n) => {
        const nr = network.nodeResults[n.id];
        return `<tr><td>${escapeHtml(n.label)}</td><td>${escapeHtml(n.systemId)}</td><td>${nr?.faultMode ?? 'nominal'}</td><td>${escapeHtml(nr?.primaryValue ?? '—')}</td><td>${(nr?.effectivePowerMW ?? 0).toFixed(2)} MW</td><td>${(nr?.sankeyLoss ?? 0).toFixed(2)} MW</td></tr>`;
      })
      .join('');

    const edgeRows = edges
      .map((e) => {
        const er = network.edgeResults[e.id];
        const src = nodes.find((n) => n.id === e.fromNodeId)?.label ?? e.fromNodeId;
        const dst = nodes.find((n) => n.id === e.toNodeId)?.label ?? e.toNodeId;
        return `<tr><td>${escapeHtml(src)} (${escapeHtml(e.fromPortId)})</td><td>${escapeHtml(dst)} (${escapeHtml(e.toPortId)})</td><td>${PORT_TYPE_META[e.portType].label}</td><td>${(er?.transferMagnitude ?? 0).toFixed(2)} ${escapeHtml(er?.unitLabel ?? '')}</td><td>${er?.utilizationPct ?? 0}% (${er?.health ?? 'nominal'})</td></tr>`;
      })
      .join('');

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Urja Lab Report - ${escapeHtml(name)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;margin:32px;line-height:1.45}h1{font-size:22px;margin:0}h2{font-size:15px;margin:24px 0 8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px}.meta{color:#64748b;font-size:12px;margin-top:4px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.card{border:1px solid #e2e8f0;border-radius:6px;padding:10px;background:#f8fafc}.k{font-size:11px;color:#64748b}.v{font-size:16px;font-weight:700;font-family:monospace}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}th{background:#f1f5f9}</style></head>
<body><h1>Urja Lab — System Builder Summary Report</h1><div class="meta">Topology: <strong>${escapeHtml(name)}</strong> · Profile: ${escapeHtml(simulation.profile.label)} · Generated: ${escapeHtml(generatedAt)}</div>
<div class="grid"><div class="card"><div class="k">Blocks / Links</div><div class="v">${network.totalBlocks} / ${network.totalEdges}</div></div><div class="card"><div class="k">Avg Efficiency</div><div class="v">${network.efficiencyPct.toFixed(1)}%</div></div><div class="card"><div class="k">24h Self-Sufficiency</div><div class="v">${simulation.selfSufficiencyPct.toFixed(1)}%</div></div><div class="card"><div class="k">24h Avg CO₂</div><div class="v">${simulation.avgCo2GPerKwh} g/kWh</div></div></div>
<h2>System Blocks</h2><table><thead><tr><th>Label</th><th>System</th><th>State</th><th>Primary Output</th><th>Effective MW</th><th>Losses</th></tr></thead><tbody>${blockRows}</tbody></table>
<h2>Typed Port Connections</h2><table><thead><tr><th>Source</th><th>Destination</th><th>Carrier</th><th>Transfer</th><th>Utilization</th></tr></thead><tbody>${edgeRows}</tbody></table>
<h2>24-Hour Dispatch KPIs (${escapeHtml(simulation.profile.label)})</h2><p style="font-size:12px">Generation: <strong>${simulation.dailyEnergyMWh.toFixed(1)} MWh</strong> · Demand: <strong>${simulation.dailyDemandMWh.toFixed(1)} MWh</strong> · Renewable Share: <strong>${simulation.renewableSharePct.toFixed(1)}%</strong> · Reliability: <strong>${simulation.reliabilityPct.toFixed(0)}%</strong> · Curtailment: <strong>${simulation.curtailmentMWh.toFixed(1)} MWh</strong> · Grid Import: <strong>${simulation.gridImportMWh.toFixed(1)} MWh</strong> · Storage Cycles: <strong>${simulation.storageCycles.toFixed(2)}/day</strong>.</p>
${economics ? `<h2>Techno-Economic Summary</h2><p style="font-size:12px">Total CapEx: <strong>$${economics.totalCapexMUSD.toFixed(1)}M</strong> · Annual O&amp;M/Fuel: <strong>$${(economics.annualFixedOpexMUSD + economics.annualVarOpexMUSD + economics.annualFuelMUSD).toFixed(2)}M/yr</strong> · LCOE (Base): <strong>$${economics.lcoeBaseUSDPerMWh.toFixed(0)}/MWh</strong> · LCOE (+Carbon): <strong>$${economics.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh</strong> · Simple Payback: <strong>${economics.simplePaybackYr >= 50 ? '50+ yr' : `${economics.simplePaybackYr.toFixed(1)} yr`}</strong> · Project NPV: <strong>${economics.npvMUSD >= 0 ? '+' : ''}$${economics.npvMUSD.toFixed(1)}M</strong> · Abated CO₂: <strong>${(economics.abatedCo2TonsYr / 1000).toFixed(1)} kt/yr</strong>.</p><p style="font-size:12px">20-Yr Project Finance: Equity/Debt <strong>$${economics.cashflow20Yr.equityInvestmentMUSD.toFixed(1)}M / $${economics.cashflow20Yr.debtPrincipalTotalMUSD.toFixed(1)}M</strong> · Min/Avg DSCR <strong>${economics.cashflow20Yr.minDscr === null ? '—' : `${economics.cashflow20Yr.minDscr.toFixed(2)}×`} / ${economics.cashflow20Yr.avgDscr === null ? '—' : `${economics.cashflow20Yr.avgDscr.toFixed(2)}×`}</strong> · 20-Yr Equity NPV <strong>${economics.cashflow20Yr.equityNpv20YrMUSD >= 0 ? '+' : ''}$${economics.cashflow20Yr.equityNpv20YrMUSD.toFixed(1)}M</strong> · Equity IRR <strong>${economics.cashflow20Yr.equityIrrAnnualPct === null ? 'N/A' : `${economics.cashflow20Yr.equityIrrAnnualPct.toFixed(1)}%`}</strong>.</p>` : ''}
${suggestions.length > 0 ? `<h2>Auto-Sizing Recommendations</h2><ul style="font-size:12px">${suggestions.map((s) => `<li><strong>${escapeHtml(s.nodeLabel)}</strong>: ${escapeHtml(s.paramLabel)} ${s.currentValue} → ${s.suggestedValue} ${escapeHtml(s.unit)} — ${escapeHtml(s.reason)}</li>`).join('')}</ul>` : ''}
</body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
    link.download = `urja-lab-report-${slug}.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Builder summary report"
    >
      <div className="urja-print-root flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        <header className="urja-no-print flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Summary Report Preview</h2>
            <p className="text-[11px] text-slate-500">
              Print to PDF or download a standalone HTML report for classes, labs, or engineering reviews.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              HTML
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
          {/* Printable Report Header */}
          <div className="border-b border-slate-200 pb-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
              Urja Lab · Engineering Summary Report
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{name}</h1>
            <div className="mt-1 text-xs text-slate-500">
              Weather Profile: <strong className="text-slate-800">{simulation.profile.label}</strong> · Generated {generatedAt}
            </div>
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10.5px] text-slate-500">Blocks / Links</div>
              <div className="font-mono text-base font-bold text-slate-900">
                {network.totalBlocks} / {network.totalEdges}
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10.5px] text-slate-500">Avg Efficiency</div>
              <div className="font-mono text-base font-bold text-teal-700">
                {network.efficiencyPct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10.5px] text-slate-500">24h Self-Sufficiency</div>
              <div className="font-mono text-base font-bold text-blue-700">
                {simulation.selfSufficiencyPct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10.5px] text-slate-500">24h Carbon Intensity</div>
              <div className="font-mono text-base font-bold text-slate-900">
                {simulation.avgCo2GPerKwh} g/kWh
              </div>
            </div>
          </div>

          {/* 24h Dispatch KPI Row */}
          <div className="rounded-md border border-slate-200 p-3">
            <h3 className="text-xs font-semibold text-slate-800">24-Hour Dispatch & Storage Performance</h3>
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3">
              <div>Generation: <strong className="font-mono">{simulation.dailyEnergyMWh.toFixed(1)} MWh</strong></div>
              <div>Demand: <strong className="font-mono">{simulation.dailyDemandMWh.toFixed(1)} MWh</strong></div>
              <div>Renewable Share: <strong className="font-mono">{simulation.renewableSharePct.toFixed(1)}%</strong></div>
              <div>Curtailment: <strong className="font-mono">{simulation.curtailmentMWh.toFixed(1)} MWh</strong></div>
              <div>Grid Import: <strong className="font-mono">{simulation.gridImportMWh.toFixed(1)} MWh</strong></div>
              <div>Reliability: <strong className="font-mono">{simulation.reliabilityPct.toFixed(0)}%</strong></div>
              {simulation.hasStorage && (
                <>
                  <div>Storage Cap: <strong className="font-mono">{simulation.storageCapacityMWh.toFixed(1)} MWh</strong></div>
                  <div>SOC Range: <strong className="font-mono">{simulation.minSocPct.toFixed(0)}–{simulation.maxSocPct.toFixed(0)}%</strong></div>
                  <div>Daily Cycles: <strong className="font-mono">{simulation.storageCycles.toFixed(2)}</strong></div>
                </>
              )}
            </div>
          </div>

          {economics && (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
              <h3 className="text-xs font-semibold text-slate-800">Techno-Economic Summary</h3>
              <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3">
                <div>Total CapEx: <strong className="font-mono">${economics.totalCapexMUSD.toFixed(1)}M</strong></div>
                <div>Annual O&amp;M + Fuel: <strong className="font-mono">${(economics.annualFixedOpexMUSD + economics.annualVarOpexMUSD + economics.annualFuelMUSD).toFixed(2)}M/yr</strong></div>
                <div>LCOE (Base): <strong className="font-mono">${economics.lcoeBaseUSDPerMWh.toFixed(0)}/MWh</strong></div>
                <div>LCOE (+Carbon): <strong className="font-mono text-blue-700">${economics.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh</strong></div>
                <div>Payback: <strong className="font-mono">{economics.simplePaybackYr >= 50 ? '50+ yr' : `${economics.simplePaybackYr.toFixed(1)} yr`}</strong></div>
                <div>NPV: <strong className={`font-mono ${economics.npvMUSD >= 0 ? 'text-teal-700' : 'text-orange-700'}`}>{economics.npvMUSD >= 0 ? '+' : ''}${economics.npvMUSD.toFixed(1)}M</strong></div>
                <div>Abated CO₂: <strong className="font-mono">{(economics.abatedCo2TonsYr / 1000).toFixed(1)} kt/yr</strong></div>
                <div>Fossil Grid Ref: <strong className="font-mono">${economics.fossilBaselineLcoeUSDPerMWh.toFixed(0)}/MWh</strong></div>
                <div>Min / Avg DSCR: <strong className="font-mono">{economics.cashflow20Yr.minDscr === null ? '—' : `${economics.cashflow20Yr.minDscr.toFixed(2)}×`} / {economics.cashflow20Yr.avgDscr === null ? '—' : `${economics.cashflow20Yr.avgDscr.toFixed(2)}×`}</strong></div>
                <div>20-Yr Equity NPV: <strong className={`font-mono ${economics.cashflow20Yr.equityNpv20YrMUSD >= 0 ? 'text-teal-700' : 'text-orange-700'}`}>{economics.cashflow20Yr.equityNpv20YrMUSD >= 0 ? '+' : ''}${economics.cashflow20Yr.equityNpv20YrMUSD.toFixed(1)}M</strong></div>
                <div>Equity IRR: <strong className="font-mono">{economics.cashflow20Yr.equityIrrAnnualPct === null ? 'N/A' : `${economics.cashflow20Yr.equityIrrAnnualPct.toFixed(1)}%`}</strong></div>
              </div>
            </div>
          )}

          {/* Blocks Inventory Table */}
          <div>
            <h3 className="mb-1.5 text-xs font-semibold text-slate-800">System Blocks ({nodes.length})</h3>
            <table className="w-full border-collapse border border-slate-200 text-left text-[11.5px]">
              <thead className="bg-slate-50 text-[10.5px] font-semibold text-slate-600">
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
                      <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-[10.5px]">{n.systemId}</td>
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

          {/* Connections Table */}
          <div>
            <h3 className="mb-1.5 text-xs font-semibold text-slate-800">Typed Port Connections ({edges.length})</h3>
            <table className="w-full border-collapse border border-slate-200 text-left text-[11.5px]">
              <thead className="bg-slate-50 text-[10.5px] font-semibold text-slate-600">
                <tr>
                  <th className="border border-slate-200 px-2.5 py-1.5">From</th>
                  <th className="border border-slate-200 px-2.5 py-1.5">To</th>
                  <th className="border border-slate-200 px-2.5 py-1.5">Carrier</th>
                  <th className="border border-slate-200 px-2.5 py-1.5 text-right">Transfer</th>
                  <th className="border border-slate-200 px-2.5 py-1.5 text-right">Util.</th>
                </tr>
              </thead>
              <tbody>
                {edges.map((e) => {
                  const er = network.edgeResults[e.id];
                  const src = nodes.find((n) => n.id === e.fromNodeId)?.label ?? e.fromNodeId;
                  const dst = nodes.find((n) => n.id === e.toNodeId)?.label ?? e.toNodeId;
                  return (
                    <tr key={e.id}>
                      <td className="border border-slate-200 px-2.5 py-1.5">{src} · <span className="font-mono text-[10px] text-slate-500">{e.fromPortId}</span></td>
                      <td className="border border-slate-200 px-2.5 py-1.5">{dst} · <span className="font-mono text-[10px] text-slate-500">{e.toPortId}</span></td>
                      <td className="border border-slate-200 px-2.5 py-1.5">{PORT_TYPE_META[e.portType].label}</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right font-mono">
                        {(er?.transferMagnitude ?? 0).toFixed(2)} {er?.unitLabel ?? ''}
                      </td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right font-mono">
                        {er?.utilizationPct ?? 0}% ({er?.health ?? 'nominal'})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {suggestions.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
              <h3 className="text-xs font-semibold text-amber-900">Auto-Sizing Recommendations ({suggestions.length})</h3>
              <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11.5px] text-amber-950">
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
