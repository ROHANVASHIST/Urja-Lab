import { useEffect, useRef } from 'react';

export interface FlowParticleEdge {
  id: string;
  ax: number;
  ay: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  bx: number;
  by: number;
  color: string;
  speed: number; // cycles per second
  radius: number;
  overload: boolean;
}

interface BuilderFlowCanvasProps {
  width: number;
  height: number;
  edges: FlowParticleEdge[];
  active: boolean;
  /** Visible viewport rect in world coordinates for culling off-screen particles */
  viewport: { minX: number; minY: number; maxX: number; maxY: number };
}

function cubicBezierPoint(
  t: number,
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
): [number, number] {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const a = mt2 * mt;
  const b = 3 * mt2 * t;
  const c = 3 * mt * t2;
  const d = t2 * t;
  return [
    a * p0x + b * p1x + c * p2x + d * p3x,
    a * p0y + b * p1y + c * p2y + d * p3y,
  ];
}

function edgeIntersectsViewport(
  e: FlowParticleEdge,
  vp: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  const minX = Math.min(e.ax, e.bx, e.c1x, e.c2x) - 16;
  const maxX = Math.max(e.ax, e.bx, e.c1x, e.c2x) + 16;
  const minY = Math.min(e.ay, e.by, e.c1y, e.c2y) - 16;
  const maxY = Math.max(e.ay, e.by, e.c1y, e.c2y) + 16;
  return !(maxX < vp.minX || minX > vp.maxX || maxY < vp.minY || minY > vp.maxY);
}

/**
 * Hardware-composited HTML5 Canvas particle flow layer for high-density Builder conduits.
 * Replaces expensive per-edge SVG <animateMotion> nodes and culls off-screen links.
 */
export function BuilderFlowCanvas({
  width,
  height,
  edges,
  active,
  viewport,
}: BuilderFlowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const edgesRef = useRef(edges);
  const viewportRef = useRef(viewport);
  edgesRef.current = edges;
  viewportRef.current = viewport;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const cw = Math.max(1, Math.min(4096, Math.round(width)));
    const ch = Math.max(1, Math.min(4096, Math.round(height)));
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!active || edges.length === 0) {
      ctx.clearRect(0, 0, cw, ch);
      return;
    }

    let rafId = 0;
    const startMs = performance.now();

    const frame = (now: number) => {
      const elapsedSec = (now - startMs) * 0.001;
      ctx.clearRect(0, 0, cw, ch);
      const vp = viewportRef.current;
      const list = edgesRef.current;

      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!edgeIntersectsViewport(e, vp)) continue;

        const baseT = (elapsedSec * e.speed) % 1;
        const t1 = baseT;
        const t2 = (baseT + 0.5) % 1;

        const [x1, y1] = cubicBezierPoint(t1, e.ax, e.ay, e.c1x, e.c1y, e.c2x, e.c2y, e.bx, e.by);
        ctx.beginPath();
        ctx.arc(x1, y1, e.radius, 0, Math.PI * 2);
        ctx.fillStyle = e.color;
        ctx.fill();

        const [x2, y2] = cubicBezierPoint(t2, e.ax, e.ay, e.c1x, e.c1y, e.c2x, e.c2y, e.bx, e.by);
        ctx.beginPath();
        ctx.arc(x2, y2, Math.max(2.2, e.radius - 0.7), 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = e.overload ? 1.6 : 1.2;
        ctx.strokeStyle = e.color;
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, edges.length, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className="pointer-events-none absolute inset-0"
      aria-hidden="true"
    />
  );
}
