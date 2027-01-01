import { SYSTEM_MODULES } from './catalogue';
import type { WorkerRequest, WorkerResponse } from './physicsWorker';
import { ActiveFault, DynamicState, SimulationOutput, SystemId, TimeSeriesSample } from './types';

export interface PhysicsSnapshot {
  systemId: SystemId;
  simTime: number;
  output: SimulationOutput;
  activeFaults: ActiveFault[];
  samples: TimeSeriesSample[];
  solverStepMs: number;
  mode: 'worker' | 'fallback';
}

type SnapshotListener = (snap: PhysicsSnapshot) => void;
type ErrorListener = (message: string) => void;

/**
 * Typed client wrapper for the Urja Lab Web Worker physics engine.
 * Keeps differential equation solvers and time-series buffering decoupled
 * from the Three.js render loop, with an automatic synchronous fallback
 * only if Web Workers are unavailable in the host environment.
 */
export class PhysicsEngineClient {
  private worker: Worker | null = null;
  private listeners = new Set<SnapshotListener>();
  private errorListeners = new Set<ErrorListener>();

  // Fallback state (used only if Worker API is blocked or fails to spawn)
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private workerWatchdog: ReturnType<typeof setTimeout> | null = null;
  private workerReady = false;
  private fbSystemId: SystemId = 'wind';
  private fbParams: Record<string, number> = {};
  private fbState: DynamicState | null = null;
  private fbFaults: ActiveFault[] = [];
  private fbSamples: TimeSeriesSample[] = [];
  private fbLastSample = -1;
  private fbPlaying = true;
  private fbSpeed = 1;

  public usingWorker: boolean;

  constructor(initialSystemId: SystemId, initialParams: Record<string, number>) {
    this.fbSystemId = initialSystemId;
    this.fbParams = { ...initialParams };
    let workerOk = false;
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./physicsWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
          const msg = event.data;
          if (msg.type === 'SNAPSHOT') {
            this.workerReady = true;
            if (this.workerWatchdog !== null) {
              clearTimeout(this.workerWatchdog);
              this.workerWatchdog = null;
            }
            this.emit({
              systemId: msg.systemId,
              simTime: msg.simTime,
              output: msg.output,
              activeFaults: msg.activeFaults,
              samples: msg.samples,
              solverStepMs: msg.solverStepMs,
              mode: 'worker',
            });
          } else if (msg.type === 'ERROR') {
            this.switchToFallback();
          }
        };
        this.worker.onerror = () => {
          this.switchToFallback();
        };
        workerOk = true;
      } catch {
        this.worker = null;
        workerOk = false;
      }
    }

    this.usingWorker = workerOk;
    if (this.worker) {
      this.post({ type: 'INIT', systemId: initialSystemId, params: initialParams });
      this.workerWatchdog = setTimeout(() => {
        if (!this.workerReady && this.worker) {
          this.switchToFallback();
        }
      }, 1200);
    } else {
      this.initFallback(initialSystemId, initialParams);
    }
  }

  private switchToFallback() {
    if (this.workerWatchdog !== null) {
      clearTimeout(this.workerWatchdog);
      this.workerWatchdog = null;
    }
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    this.usingWorker = false;
    if (!this.fbState) {
      this.initFallback(this.fbSystemId, this.fbParams);
    }
  }

  public onSnapshot(cb: SnapshotListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public onError(cb: ErrorListener): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }

  public setSystem(systemId: SystemId, params: Record<string, number>) {
    this.fbSystemId = systemId;
    this.fbParams = { ...params };
    if (this.worker) {
      this.post({ type: 'SET_SYSTEM', systemId, params });
    } else {
      this.initFallback(systemId, params);
    }
  }

  public updateParams(params: Record<string, number>) {
    this.fbParams = { ...params };
    if (this.worker) {
      this.post({ type: 'UPDATE_PARAMS', params });
    } else {
      this.stepFallback(0.016, false);
    }
  }

  public setPlaying(playing: boolean) {
    this.fbPlaying = playing;
    if (this.worker) {
      this.post({ type: 'SET_PLAYING', playing });
    }
  }

  public setSpeed(speed: number) {
    this.fbSpeed = speed;
    if (this.worker) {
      this.post({ type: 'SET_SPEED', speed });
    }
  }

  public injectFault(faultId: string, durationSec: number) {
    if (this.worker) {
      this.post({ type: 'INJECT_FAULT', faultId, durationSec });
    } else {
      const nowT = this.fbState?.t ?? 0;
      const duration = durationSec * (this.fbSpeed === 1 ? 1 : 0.8 + this.fbSpeed * 0.2);
      this.fbFaults = [
        ...this.fbFaults.filter((f) => f.id !== faultId),
        { id: faultId, startedAt: nowT, endsAt: nowT + duration },
      ];
      this.fbPlaying = true;
      this.stepFallback(0.016, true);
    }
  }

  public clearFaults() {
    if (this.worker) {
      this.post({ type: 'CLEAR_FAULTS' });
    } else {
      this.fbFaults = [];
      this.stepFallback(0.016, false);
    }
  }

  public resetSim(params: Record<string, number>) {
    this.fbParams = { ...params };
    if (this.worker) {
      this.post({ type: 'RESET_SIM', params });
    } else {
      this.initFallback(this.fbSystemId, params);
    }
  }

  public stepOnce(dt = 0.2) {
    if (this.worker) {
      this.post({ type: 'STEP_ONCE', dt });
    } else {
      this.stepFallback(dt, true);
    }
  }

  public dispose() {
    if (this.workerWatchdog !== null) {
      clearTimeout(this.workerWatchdog);
      this.workerWatchdog = null;
    }
    if (this.worker) {
      this.post({ type: 'DISPOSE' });
      this.worker.terminate();
      this.worker = null;
    }
    if (this.fallbackTimer !== null) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    this.listeners.clear();
    this.errorListeners.clear();
  }

  private post(msg: WorkerRequest) {
    this.worker?.postMessage(msg);
  }

  private emit(snap: PhysicsSnapshot) {
    this.listeners.forEach((cb) => cb(snap));
  }

  private initFallback(systemId: SystemId, params: Record<string, number>) {
    this.fbSystemId = systemId;
    this.fbParams = { ...params };
    this.fbFaults = [];
    const mod = SYSTEM_MODULES[systemId];
    this.fbState = mod.createInitialState(this.fbParams);
    const res = mod.step(this.fbState, this.fbParams, 0.05, []);
    this.fbState = res.nextState;
    this.fbSamples = [{ t: Number(this.fbState.t.toFixed(2)), values: res.output.channels }];
    this.fbLastSample = this.fbState.t;
    this.emit({
      systemId,
      simTime: this.fbState.t,
      output: res.output,
      activeFaults: [],
      samples: [...this.fbSamples],
      solverStepMs: 0,
      mode: 'fallback',
    });

    if (this.fallbackTimer === null) {
      this.fallbackTimer = setInterval(() => {
        if (!this.fbPlaying) return;
        this.stepFallback(0.1 * this.fbSpeed, true);
      }, 100);
    }
  }

  private stepFallback(dt: number, record: boolean) {
    if (!this.fbState) return;
    const mod = SYSTEM_MODULES[this.fbSystemId];
    this.fbFaults = this.fbFaults.filter((f) => this.fbState!.t <= f.endsAt);
    const t0 = performance.now();
    const { nextState, output } = mod.step(this.fbState, this.fbParams, dt, this.fbFaults);
    const solverStepMs = performance.now() - t0;
    this.fbState = nextState;
    if (record && nextState.t - this.fbLastSample >= Math.max(0.2, this.fbSpeed * 0.14)) {
      this.fbLastSample = nextState.t;
      this.fbSamples.push({ t: Number(nextState.t.toFixed(2)), values: output.channels });
      if (this.fbSamples.length > 120) {
        this.fbSamples = this.fbSamples.slice(this.fbSamples.length - 120);
      }
    }
    this.emit({
      systemId: this.fbSystemId,
      simTime: nextState.t,
      output,
      activeFaults: [...this.fbFaults],
      samples: [...this.fbSamples],
      solverStepMs,
      mode: 'fallback',
    });
  }
}
