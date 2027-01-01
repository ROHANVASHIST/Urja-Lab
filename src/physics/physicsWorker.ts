/// <reference lib="webworker" />

import { SYSTEM_MODULES } from './catalogue';
import { ActiveFault, DynamicState, SimulationOutput, SystemId, TimeSeriesSample } from './types';

export type WorkerRequest =
  | { type: 'INIT'; systemId: SystemId; params: Record<string, number> }
  | { type: 'SET_SYSTEM'; systemId: SystemId; params: Record<string, number> }
  | { type: 'UPDATE_PARAMS'; params: Record<string, number> }
  | { type: 'SET_PLAYING'; playing: boolean }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'INJECT_FAULT'; faultId: string; durationSec: number }
  | { type: 'CLEAR_FAULTS' }
  | { type: 'RESET_SIM'; params: Record<string, number> }
  | { type: 'STEP_ONCE'; dt: number }
  | { type: 'DISPOSE' };

export type WorkerResponse =
  | {
      type: 'SNAPSHOT';
      systemId: SystemId;
      simTime: number;
      output: SimulationOutput;
      activeFaults: ActiveFault[];
      samples: TimeSeriesSample[];
      solverStepMs: number;
    }
  | {
      type: 'ERROR';
      message: string;
    };

let currentSystemId: SystemId = 'wind';
let currentParams: Record<string, number> = {};
let currentState: DynamicState | null = null;
let activeFaults: ActiveFault[] = [];
let samples: TimeSeriesSample[] = [];
let lastSampleTime = -1;
let playing = true;
let speed = 1;
let tickTimer: ReturnType<typeof setInterval> | null = null;

const MAX_SAMPLES = 120;
const TICK_MS = 200;

function resetBuffer(initialOutput: SimulationOutput, t: number) {
  samples = [{ t: Number(t.toFixed(2)), values: initialOutput.channels }];
  lastSampleTime = t;
}

function stepAndPost(dt: number, recordSample: boolean) {
  const mod = SYSTEM_MODULES[currentSystemId];
  if (!currentState) {
    currentState = mod.createInitialState(currentParams);
  }

  // Expire completed faults
  activeFaults = activeFaults.filter((f) => currentState!.t <= f.endsAt);

  const t0 = performance.now();
  const { nextState, output } = mod.step(currentState, currentParams, dt, activeFaults);
  const solverStepMs = performance.now() - t0;

  currentState = nextState;

  if (recordSample && nextState.t - lastSampleTime >= Math.max(0.2, speed * 0.14)) {
    lastSampleTime = nextState.t;
    samples.push({ t: Number(nextState.t.toFixed(2)), values: output.channels });
    if (samples.length > MAX_SAMPLES) {
      samples = samples.slice(samples.length - MAX_SAMPLES);
    }
  }

  const msg: WorkerResponse = {
    type: 'SNAPSHOT',
    systemId: currentSystemId,
    simTime: nextState.t,
    output,
    activeFaults: [...activeFaults],
    samples: [...samples],
    solverStepMs,
  };
  self.postMessage(msg);
}

function ensureLoop() {
  if (tickTimer !== null) return;
  tickTimer = setInterval(() => {
    if (!playing || !currentState) return;
    try {
      const dt = (TICK_MS / 1000) * speed;
      stepAndPost(dt, true);
    } catch (err) {
      self.postMessage({
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Physics solver error',
      } satisfies WorkerResponse);
    }
  }, TICK_MS);
}

function stopLoop() {
  if (tickTimer !== null) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  try {
    switch (data.type) {
      case 'INIT':
      case 'SET_SYSTEM': {
        currentSystemId = data.systemId;
        currentParams = { ...data.params };
        activeFaults = [];
        const mod = SYSTEM_MODULES[currentSystemId];
        currentState = mod.createInitialState(currentParams);
        const initRes = mod.step(currentState, currentParams, 0.05, []);
        currentState = initRes.nextState;
        resetBuffer(initRes.output, currentState.t);
        self.postMessage({
          type: 'SNAPSHOT',
          systemId: currentSystemId,
          simTime: currentState.t,
          output: initRes.output,
          activeFaults: [],
          samples: [...samples],
          solverStepMs: 0,
        } satisfies WorkerResponse);
        ensureLoop();
        break;
      }

      case 'UPDATE_PARAMS': {
        currentParams = { ...data.params };
        // Immediate L1/L2 response (<100ms target) on parameter change
        stepAndPost(0.016, false);
        break;
      }

      case 'SET_PLAYING': {
        playing = data.playing;
        break;
      }

      case 'SET_SPEED': {
        speed = Math.max(0.25, Math.min(40, data.speed));
        break;
      }

      case 'INJECT_FAULT': {
        const nowT = currentState?.t ?? 0;
        const duration = data.durationSec * (speed === 1 ? 1 : 0.8 + speed * 0.2);
        activeFaults = [
          ...activeFaults.filter((f) => f.id !== data.faultId),
          { id: data.faultId, startedAt: nowT, endsAt: nowT + duration },
        ];
        playing = true;
        stepAndPost(0.016, true);
        break;
      }

      case 'CLEAR_FAULTS': {
        activeFaults = [];
        stepAndPost(0.016, false);
        break;
      }

      case 'RESET_SIM': {
        currentParams = { ...data.params };
        activeFaults = [];
        const mod = SYSTEM_MODULES[currentSystemId];
        currentState = mod.createInitialState(currentParams);
        const res = mod.step(currentState, currentParams, 0.05, []);
        currentState = res.nextState;
        resetBuffer(res.output, currentState.t);
        stepAndPost(0.001, false);
        break;
      }

      case 'STEP_ONCE': {
        stepAndPost(Math.max(0.001, Math.min(2, data.dt)), true);
        break;
      }

      case 'DISPOSE': {
        stopLoop();
        self.close();
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      message: err instanceof Error ? err.message : 'Unexpected physics worker error',
    } satisfies WorkerResponse);
  }
};
