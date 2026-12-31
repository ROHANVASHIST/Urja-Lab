import { RefObject, useEffect, useRef } from 'react';
import { OverlayMode } from '../scene/thermalMap';

export type EnergyCarrier = 'electric' | 'thermal' | 'fluid';

interface HeroEnergyFlowCanvasProps {
  containerRef: RefObject<HTMLElement | null>;
  accentCarrier: EnergyCarrier;
  /** Normalized 0..1 load/intensity factor derived from active hero slider */
  intensity: number;
  overlayMode: OverlayMode;
}

interface Conduit {
  p0: [number, number];
  c1: [number, number];
  c2: [number, number];
  p3: [number, number];
  carrier: EnergyCarrier;
  weight: number;
  baseSpeed: number;
}

interface Particle {
  conduitIdx: number;
  t: number;
  speedMul: number;
  size: number;
  phase: number;
  offsetX: number;
  offsetY: number;
  vx: number;
  vy: number;
}

interface PulseWave {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
}

const CARRIER_RGB: Record<EnergyCarrier, [number, number, number]> = {
  electric: [29, 78, 216], // cobalt #1D4ED8
  thermal: [234, 88, 12],  // orange #EA580C
  fluid: [13, 148, 136],   // teal   #0D9488
};

// Normalized [0..1] architectural energy conduit curves spanning the hero canvas
const CONDUITS: Conduit[] = [
  { p0: [-0.04, 0.16], c1: [0.18, 0.12], c2: [0.34, 0.30], p3: [0.58, 0.24], carrier: 'electric', weight: 1.5, baseSpeed: 0.11 },
  { p0: [-0.04, 0.30], c1: [0.22, 0.24], c2: [0.36, 0.46], p3: [0.68, 0.36], carrier: 'fluid', weight: 1.25, baseSpeed: 0.09 },
  { p0: [-0.04, 0.56], c1: [0.16, 0.62], c2: [0.32, 0.42], p3: [0.54, 0.52], carrier: 'thermal', weight: 1.4, baseSpeed: 0.10 },
  { p0: [-0.04, 0.78], c1: [0.24, 0.74], c2: [0.42, 0.86], p3: [0.76, 0.78], carrier: 'electric', weight: 1.2, baseSpeed: 0.095 },
  { p0: [0.06, 0.96],  c1: [0.26, 0.80], c2: [0.46, 0.68], p3: [1.04, 0.72], carrier: 'fluid', weight: 1.35, baseSpeed: 0.088 },
  { p0: [0.14, -0.04], c1: [0.28, 0.18], c2: [0.48, 0.14], p3: [0.84, 0.06], carrier: 'thermal', weight: 1.15, baseSpeed: 0.105 },
  { p0: [0.32, 1.04],  c1: [0.44, 0.84], c2: [0.64, 0.88], p3: [1.04, 0.56], carrier: 'electric', weight: 1.35, baseSpeed: 0.115 },
  { p0: [0.40, 0.02],  c1: [0.56, 0.16], c2: [0.78, 0.08], p3: [1.04, 0.18], carrier: 'electric', weight: 1.2, baseSpeed: 0.12 },
  { p0: [0.44, 0.92],  c1: [0.62, 0.78], c2: [0.82, 0.92], p3: [1.04, 0.86], carrier: 'thermal', weight: 1.25, baseSpeed: 0.092 },
  { p0: [-0.03, 0.44], c1: [0.14, 0.38], c2: [0.28, 0.68], p3: [0.48, 0.84], carrier: 'fluid', weight: 1.1, baseSpeed: 0.085 },
  { p0: [0.26, -0.03], c1: [0.38, 0.22], c2: [0.56, 0.34], p3: [0.96, 0.28], carrier: 'fluid', weight: 1.15, baseSpeed: 0.098 },
  { p0: [0.58, 1.04],  c1: [0.72, 0.86], c2: [0.86, 0.68], p3: [1.04, 0.40], carrier: 'thermal', weight: 1.15, baseSpeed: 0.102 },
];

// Busbar junctions in normalized space
const NODES: { x: number; y: number; carrier: EnergyCarrier; r: number }[] = [
  { x: 0.16, y: 0.16, carrier: 'electric', r: 3.5 },
  { x: 0.24, y: 0.42, carrier: 'fluid', r: 3.0 },
  { x: 0.18, y: 0.76, carrier: 'thermal', r: 3.5 },
  { x: 0.44, y: 0.26, carrier: 'electric', r: 4.0 },
  { x: 0.46, y: 0.86, carrier: 'fluid', r: 3.5 },
  { x: 0.74, y: 0.84, carrier: 'electric', r: 3.5 },
  { x: 0.88, y: 0.11, carrier: 'thermal', r: 3.0 },
  { x: 0.36, y: 0.62, carrier: 'thermal', r: 2.8 },
];

function cubicPoint(
  p0: [number, number],
  c1: [number, number],
  c2: [number, number],
  p3: [number, number],
  t: number,
  w: number,
  h: number,
): [number, number] {
  const u = 1 - t;
  const u2 = u * u;
  const u3 = u2 * u;
  const t2 = t * t;
  const t3 = t2 * t;
  const x = (u3 * p0[0] + 3 * u2 * t * c1[0] + 3 * u * t2 * c2[0] + t3 * p3[0]) * w;
  const y = (u3 * p0[1] + 3 * u2 * t * c1[1] + 3 * u * t2 * c2[1] + t3 * p3[1]) * h;
  return [x, y];
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

export function HeroEnergyFlowCanvas({
  containerRef,
  accentCarrier,
  intensity,
  overlayMode,
}: HeroEnergyFlowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ accentCarrier, intensity, overlayMode });
  propsRef.current = { accentCarrier, intensity, overlayMode };

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = containerRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = Math.max(1, host.clientWidth);
    let height = Math.max(1, host.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let disposed = false;
    let rafId = 0;
    let resizeRafId = 0;

    const syncSize = (w: number, h: number) => {
      width = Math.max(1, Math.round(w));
      height = Math.max(1, Math.round(h));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize(width, height);

    // Deterministic initial particle scatter along all conduits
    const particles: Particle[] = [];
    for (let i = 0; i < CONDUITS.length; i++) {
      const perConduit = 5;
      for (let j = 0; j < perConduit; j++) {
        particles.push({
          conduitIdx: i,
          t: (j / perConduit + ((i * 37) % 100) / 500) % 1,
          speedMul: 0.8 + (((i * 19 + j * 43) % 100) / 100) * 0.55,
          size: 2.0 + (((i + j * 3) % 4) * 0.45),
          phase: (i * 1.7 + j * 2.3) % (Math.PI * 2),
          offsetX: 0,
          offsetY: 0,
          vx: 0,
          vy: 0,
        });
      }
    }

    const pulses: PulseWave[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, a, label, canvas[aria-label]')) return;
      const rect = host.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const { accentCarrier: ac } = propsRef.current;
      pulses.push({
        x: px,
        y: py,
        radius: 8,
        alpha: 0.42,
        color: rgba(CARRIER_RGB[ac], 1),
      });
      if (pulses.length > 6) pulses.shift();
    };

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave);
    host.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nw = Math.max(1, Math.round(entry.contentRect.width));
      const nh = Math.max(1, Math.round(entry.contentRect.height));
      if (nw === width && nh === height) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        syncSize(nw, nh);
        if (prefersReduced) drawFrame(0, 0);
      });
    });
    ro.observe(host);

    const drawFrame = (dt: number, elapsed: number) => {
      const { accentCarrier: ac, intensity: inten, overlayMode: oMode } = propsRef.current;
      const speedScale = 0.65 + Math.min(1, Math.max(0, inten)) * 1.15;
      const accentBoostCarrier: EnergyCarrier =
        oMode === 'thermal' ? 'thermal' : oMode === 'stress' ? 'electric' : ac;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle interactive cursor flux halo
      if (pointer.active) {
        const rgb = CARRIER_RGB[accentBoostCarrier];
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          170,
        );
        grad.addColorStop(0, rgba(rgb, 0.09));
        grad.addColorStop(0.55, rgba(rgb, 0.03));
        grad.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 170, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Crisp architectural Bézier conduit lines
      for (let i = 0; i < CONDUITS.length; i++) {
        const c = CONDUITS[i];
        const isHero = c.carrier === ac || c.carrier === accentBoostCarrier;
        const rgb = CARRIER_RGB[c.carrier];

        ctx.beginPath();
        ctx.moveTo(c.p0[0] * width, c.p0[1] * height);
        ctx.bezierCurveTo(
          c.c1[0] * width,
          c.c1[1] * height,
          c.c2[0] * width,
          c.c2[1] * height,
          c.p3[0] * width,
          c.p3[1] * height,
        );
        ctx.strokeStyle = rgba(rgb, isHero ? 0.16 : 0.085);
        ctx.lineWidth = c.weight;
        ctx.stroke();

        // Fine dashed carrier overlay for technical schematic depth
        if (isHero) {
          ctx.save();
          ctx.setLineDash([5, 11]);
          ctx.lineDashOffset = -elapsed * 22 * speedScale;
          ctx.strokeStyle = rgba(rgb, 0.18);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Busbar junction nodes
      for (let i = 0; i < NODES.length; i++) {
        const n = NODES[i];
        const nx = n.x * width;
        const ny = n.y * height;
        const rgb = CARRIER_RGB[n.carrier];
        const dx = pointer.active ? nx - pointer.x : 9999;
        const dy = pointer.active ? ny - pointer.y : 9999;
        const dist = Math.hypot(dx, dy);
        const nearBoost = dist < 190 ? (1 - dist / 190) * 0.5 : 0;

        // Outer ring
        ctx.beginPath();
        ctx.arc(nx, ny, n.r + 3.5 + nearBoost * 4, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(rgb, 0.16 + nearBoost * 0.35);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Inner crisp node dot
        ctx.beginPath();
        ctx.arc(nx, ny, n.r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = rgba(rgb, 0.45 + nearBoost * 0.45);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 4. Directional energy particles with trails and cursor deflection
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const c = CONDUITS[p.conduitIdx];
        const rgb = CARRIER_RGB[c.carrier];
        const isHero = c.carrier === ac || c.carrier === accentBoostCarrier;

        if (!prefersReduced) {
          p.t = (p.t + c.baseSpeed * p.speedMul * speedScale * dt) % 1;
        }

        const [bx, by] = cubicPoint(c.p0, c.c1, c.c2, c.p3, p.t, width, height);

        // Cursor field deflection (soft spring back onto conduit)
        if (pointer.active && !prefersReduced) {
          const px = bx + p.offsetX;
          const py = by + p.offsetY;
          const dx = px - pointer.x;
          const dy = py - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 150 && dist > 1) {
            const force = ((1 - dist / 150) * 240) / dist;
            // Subtle swirl + outward push
            p.vx += (dx * force - dy * force * 0.25) * dt;
            p.vy += (dy * force + dx * force * 0.25) * dt;
          }
        }
        // Spring return & damping
        p.vx += (-p.offsetX * 14 - p.vx * 6.5) * dt;
        p.vy += (-p.offsetY * 14 - p.vy * 6.5) * dt;
        p.offsetX += p.vx * dt;
        p.offsetY += p.vy * dt;

        const x = bx + p.offsetX;
        const y = by + p.offsetY;

        // Edge fade at [0..0.08] and [0.92..1]
        const edgeFade = Math.min(1, p.t / 0.08, (1 - p.t) / 0.08);
        const alphaBase = isHero ? 0.62 : 0.34;
        const alpha = alphaBase * edgeFade;

        // Velocity trail
        const trailT = Math.max(0, p.t - 0.028 * speedScale);
        const [tx0, ty0] = cubicPoint(c.p0, c.c1, c.c2, c.p3, trailT, width, height);
        const tx = tx0 + p.offsetX * 0.6;
        const ty = ty0 + p.offsetY * 0.6;

        const trailGrad = ctx.createLinearGradient(tx, ty, x, y);
        trailGrad.addColorStop(0, rgba(rgb, 0));
        trailGrad.addColorStop(1, rgba(rgb, alpha * 0.72));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = p.size * 0.9;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Crisp particle core
        ctx.beginPath();
        ctx.arc(x, y, p.size + (isHero ? 0.4 : 0), 0, Math.PI * 2);
        ctx.fillStyle = rgba(rgb, alpha);
        ctx.fill();

        // Soft highlight ring near cursor
        if (pointer.active) {
          const d = Math.hypot(x - pointer.x, y - pointer.y);
          if (d < 130) {
            ctx.beginPath();
            ctx.arc(x, y, p.size + 3.2, 0, Math.PI * 2);
            ctx.strokeStyle = rgba(rgb, (1 - d / 130) * 0.45);
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // 5. Expanding click pulse waves
      for (let i = pulses.length - 1; i >= 0; i--) {
        const wv = pulses[i];
        wv.radius += 260 * dt;
        wv.alpha -= 0.7 * dt;
        if (wv.alpha <= 0.01) {
          pulses.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(wv.x, wv.y, wv.radius, 0, Math.PI * 2);
        ctx.strokeStyle = wv.color.replace(',1)', `,${wv.alpha.toFixed(3)})`);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    };

    if (prefersReduced) {
      drawFrame(0, 0);
    } else {
      let last = performance.now();
      let elapsed = 0;
      const tick = (now: number) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        if (!document.hidden) {
          elapsed += dt;
          drawFrame(dt, elapsed);
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('pointerdown', onPointerDown);
    };
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
