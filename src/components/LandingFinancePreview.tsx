import { Activity } from 'lucide-react';
import { useMemo } from 'react';
import { getWeatherProfile, simulateBuilder24h } from '../physics/builderDispatch';
import { STARTER_BLUEPRINTS } from '../physics/builderEngine';
import {
  DEFAULT_ECON_ASSUMPTIONS,
  DEFAULT_MONTE_CARLO_CONFIG,
  evaluateNetworkEconomics,
  runMonteCarloSimulation,
} from '../physics/technoEconomics';

export function LandingFinancePreview({ onOpenBuilder }: { onOpenBuilder: () => void }) {
  const financePreview = useMemo(() => {
    const bp = STARTER_BLUEPRINTS[2] ?? STARTER_BLUEPRINTS[0];
    const prof = getWeatherProfile('summer-peak');
    const sim = simulateBuilder24h(bp.nodes, bp.edges, prof);
    const econ = evaluateNetworkEconomics(bp.nodes, bp.edges, sim, DEFAULT_ECON_ASSUMPTIONS);
    const mc = runMonteCarloSimulation(econ, DEFAULT_ECON_ASSUMPTIONS, {
      ...DEFAULT_MONTE_CARLO_CONFIG,
      trials: 500,
    });
    return { name: bp.name, econ, mc };
  }, []);

  const sweepMax = Math.max(
    140,
    ...financePreview.econ.carbonSweep.map((p) => Math.max(p.buildLcoe, p.fossilLcoe)),
  );
  const sweepPath = (key: 'buildLcoe' | 'fossilLcoe') =>
    financePreview.econ.carbonSweep
      .map((p, i) => {
        const x = 18 + (p.price / 250) * 264;
        const y = 104 - (p[key] / sweepMax) * 84;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const histMax = Math.max(1, ...financePreview.mc.npv.histogram.map((b) => b.count));

  return (
    <div className="studio-card rounded-xl p-6 lg:col-span-12">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="text-xs font-mono text-slate-500">03. Project finance & risk</div>
          <h3 className="mt-1.5 text-xl font-semibold text-slate-900">
            CapEx, 20-year DSCR, and Monte Carlo percentiles
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Every Builder network updates live financial metrics across carbon pricing
            ($0–$250/tCO₂), 240-month debt amortization, 2D sensitivity heatmaps, and
            2,000-trial probabilistic risk distributions.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 font-mono tabular-nums">
            <div>
              <div className="font-sans text-[10.5px] text-slate-500">Sample CapEx</div>
              <div className="text-base font-bold text-slate-900">
                ${financePreview.econ.totalCapexMUSD.toFixed(0)}M
              </div>
            </div>
            <div>
              <div className="font-sans text-[10.5px] text-slate-500">Base LCOE</div>
              <div className="text-base font-bold text-blue-700">
                ${financePreview.econ.lcoeWithCarbonUSDPerMWh.toFixed(0)}/MWh
              </div>
            </div>
            <div>
              <div className="font-sans text-[10.5px] text-slate-500">MC Trials</div>
              <div className="text-base font-bold text-teal-700">2,000</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenBuilder}
            className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5" />
            Explore Finance & Risk Tools
          </button>
        </div>

        {/* Live computed mini visualizations */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Carbon Price vs LCOE
              </span>
              <span className="text-[10.5px] text-slate-500">
                {financePreview.name}
              </span>
            </div>
            <svg viewBox="0 0 300 120" className="mt-2 h-[118px] w-full">
              <line x1="18" x2="282" y1="104" y2="104" stroke="#cbd5e1" />
              <path d={sweepPath('fossilLcoe')} fill="none" stroke="#ea580c" strokeWidth="2" strokeDasharray="4 3" />
              <path d={sweepPath('buildLcoe')} fill="none" stroke="#1d4ed8" strokeWidth="2.4" />
              <text x="18" y="116" className="fill-slate-500 font-mono text-[8.5px]">$0/tCO₂</text>
              <text x="282" y="116" textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">$250/tCO₂</text>
            </svg>
            <div className="mt-1 flex items-center gap-4 text-[10.5px] text-slate-600">
              <span>Blue: build LCOE</span>
              <span aria-hidden="true">·</span>
              <span>Orange dashed: fossil grid</span>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                20-Yr Equity NPV Distribution
              </span>
              <span className="font-mono text-[10.5px] text-teal-700">
                P50 ${financePreview.mc.npv.p50.toFixed(0)}M
              </span>
            </div>
            <svg viewBox="0 0 300 120" className="mt-2 h-[118px] w-full">
              <line x1="18" x2="282" y1="104" y2="104" stroke="#cbd5e1" />
              {financePreview.mc.npv.histogram.map((b, i) => {
                const bw = 264 / financePreview.mc.npv.histogram.length;
                const bh = (b.count / histMax) * 82;
                const midBand =
                  b.mid >= financePreview.mc.npv.p10 &&
                  b.mid <= financePreview.mc.npv.p90;
                return (
                  <rect
                    key={i}
                    x={18 + i * bw + 0.6}
                    y={104 - bh}
                    width={Math.max(1, bw - 1.2)}
                    height={bh}
                    fill={midBand ? '#0d9488' : '#94a3b8'}
                    fillOpacity={midBand ? 0.85 : 0.4}
                    rx={1}
                  />
                );
              })}
              <text x="18" y="116" className="fill-slate-500 font-mono text-[8.5px]">
                P10 ${financePreview.mc.npv.p10.toFixed(0)}M
              </text>
              <text x="282" y="116" textAnchor="end" className="fill-slate-500 font-mono text-[8.5px]">
                P90 ${financePreview.mc.npv.p90.toFixed(0)}M
              </text>
            </svg>
            <div className="mt-1 flex items-center gap-4 text-[10.5px] text-slate-600">
              <span>Teal: P10–P90 band</span>
              <span aria-hidden="true">·</span>
              <span>CapEx, resource & tariff ±σ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
