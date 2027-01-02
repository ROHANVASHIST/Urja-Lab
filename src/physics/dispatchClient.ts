import {
  computeZeroDeficitSizingPlan,
  DispatchSimulationResult,
  simulateBuilder24h,
  WeatherProfile,
  ZeroDeficitSizingPlan,
} from './builderDispatch';
import type { DispatchWorkerRequest, DispatchWorkerResponse } from './dispatchWorker';
import {
  computeDispatchCacheKey,
  getCachedDispatch,
  getCachedDispatchSync,
  setCachedDispatch,
} from './profileCache';
import { BuilderEdgeRecord, BuilderNodeRecord } from './storage';

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
}

interface QueuedTask {
  req: DispatchWorkerRequest;
  resolve: (value: unknown) => void;
  fallback: () => unknown;
  timer: number;
}

/**
 * Lazily spawned Web Worker pool for Builder multi-node 24h dispatch calculations.
 * Disposes immediately when leaving Builder so no idle workers consume resources.
 */
export class DispatchWorkerPool {
  private slots: WorkerSlot[] = [];
  private nextId = 1;
  private inflight = new Map<number, { slot: WorkerSlot; resolve: (v: unknown) => void; timer: number; fallback: () => unknown }>();
  private queue: QueuedTask[] = [];
  private disabled = false;

  private ensurePool() {
    if (this.disabled || this.slots.length > 0 || typeof Worker === 'undefined') return;
    const poolSize =
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency >= 4 ? 2 : 1;
    try {
      for (let i = 0; i < poolSize; i++) {
        const worker = new Worker(new URL('./dispatchWorker.ts', import.meta.url), {
          type: 'module',
        });
        const slot: WorkerSlot = { worker, busy: false };
        worker.onmessage = (event: MessageEvent<DispatchWorkerResponse>) => {
          const data = event.data;
          const pending = this.inflight.get(data.id);
          if (!pending) return;
          window.clearTimeout(pending.timer);
          this.inflight.delete(data.id);
          pending.slot.busy = false;
          if (data.type === 'error') {
            pending.resolve(pending.fallback());
          } else {
            pending.resolve(data.result);
          }
          this.drainQueue();
        };
        worker.onerror = () => {
          this.disableAndFallback();
        };
        this.slots.push(slot);
      }
    } catch {
      this.disabled = true;
    }
  }

  private disableAndFallback() {
    this.disabled = true;
    for (const [, p] of this.inflight) {
      window.clearTimeout(p.timer);
      p.resolve(p.fallback());
    }
    this.inflight.clear();
    while (this.queue.length > 0) {
      const q = this.queue.shift()!;
      window.clearTimeout(q.timer);
      q.resolve(q.fallback());
    }
    this.dispose();
  }

  private drainQueue() {
    for (const slot of this.slots) {
      if (slot.busy) continue;
      const task = this.queue.shift();
      if (!task) break;
      this.dispatchToSlot(slot, task);
    }
  }

  private dispatchToSlot(slot: WorkerSlot, task: QueuedTask) {
    slot.busy = true;
    this.inflight.set(task.req.id, {
      slot,
      resolve: task.resolve,
      timer: task.timer,
      fallback: task.fallback,
    });
    try {
      slot.worker.postMessage(task.req);
    } catch {
      window.clearTimeout(task.timer);
      this.inflight.delete(task.req.id);
      slot.busy = false;
      task.resolve(task.fallback());
      this.drainQueue();
    }
  }

  private enqueue<T>(
    buildReq: (id: number) => DispatchWorkerRequest,
    fallback: () => T,
  ): Promise<T> {
    this.ensurePool();
    if (this.disabled || this.slots.length === 0) {
      return Promise.resolve(fallback());
    }
    return new Promise<T>((resolve) => {
      const id = this.nextId++;
      const req = buildReq(id);
      const timer = window.setTimeout(() => {
        const active = this.inflight.get(id);
        if (active) {
          this.inflight.delete(id);
          active.slot.busy = false;
          resolve(fallback());
          this.drainQueue();
        } else {
          const qi = this.queue.findIndex((q) => q.req.id === id);
          if (qi >= 0) {
            this.queue.splice(qi, 1);
            resolve(fallback());
          }
        }
      }, 900);

      const task: QueuedTask = {
        req,
        resolve: resolve as (v: unknown) => void,
        fallback,
        timer,
      };
      const freeSlot = this.slots.find((s) => !s.busy);
      if (freeSlot) {
        this.dispatchToSlot(freeSlot, task);
      } else {
        this.queue.push(task);
      }
    });
  }

  async simulate24hCached(
    nodes: BuilderNodeRecord[],
    edges: BuilderEdgeRecord[],
    profile: WeatherProfile,
  ): Promise<{ sim: DispatchSimulationResult; fromCache: boolean }> {
    const profileSig = `${profile.id}:${profile.solar.join(',')}:${profile.wind.join(',')}:${profile.demand.join(',')}`;
    const key = computeDispatchCacheKey(nodes, edges, profileSig);

    const mem = getCachedDispatchSync(key);
    if (mem) return { sim: mem, fromCache: true };

    const idb = await getCachedDispatch(key);
    if (idb) return { sim: idb, fromCache: true };

    const sim = await this.enqueue<DispatchSimulationResult>(
      (id) => ({ id, type: 'simulate24h', nodes, edges, profile }),
      () => simulateBuilder24h(nodes, edges, profile),
    );
    setCachedDispatch(key, sim);
    return { sim, fromCache: false };
  }

  computeZeroDeficitPlan(
    nodes: BuilderNodeRecord[],
    edges: BuilderEdgeRecord[],
    profile: WeatherProfile,
  ): Promise<ZeroDeficitSizingPlan> {
    return this.enqueue<ZeroDeficitSizingPlan>(
      (id) => ({ id, type: 'zeroDeficitPlan', nodes, edges, profile }),
      () => computeZeroDeficitSizingPlan(nodes, edges, profile),
    );
  }

  dispose() {
    for (const [, p] of this.inflight) {
      window.clearTimeout(p.timer);
    }
    this.inflight.clear();
    this.queue.forEach((q) => window.clearTimeout(q.timer));
    this.queue = [];
    for (const slot of this.slots) {
      try {
        slot.worker.terminate();
      } catch {
        // Ignore termination failures.
      }
    }
    this.slots = [];
  }
}
