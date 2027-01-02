import {
  computeZeroDeficitSizingPlan,
  DispatchSimulationResult,
  simulateBuilder24h,
  WeatherProfile,
  ZeroDeficitSizingPlan,
} from './builderDispatch';
import { BuilderEdgeRecord, BuilderNodeRecord } from './storage';

export type DispatchWorkerRequest =
  | {
      id: number;
      type: 'simulate24h';
      nodes: BuilderNodeRecord[];
      edges: BuilderEdgeRecord[];
      profile: WeatherProfile;
    }
  | {
      id: number;
      type: 'zeroDeficitPlan';
      nodes: BuilderNodeRecord[];
      edges: BuilderEdgeRecord[];
      profile: WeatherProfile;
    };

export type DispatchWorkerResponse =
  | { id: number; type: 'simulate24h'; result: DispatchSimulationResult }
  | { id: number; type: 'zeroDeficitPlan'; result: ZeroDeficitSizingPlan }
  | { id: number; type: 'error'; message: string };

self.onmessage = (event: MessageEvent<DispatchWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'simulate24h') {
      const result = simulateBuilder24h(req.nodes, req.edges, req.profile);
      const msg: DispatchWorkerResponse = { id: req.id, type: 'simulate24h', result };
      self.postMessage(msg);
      return;
    }
    if (req.type === 'zeroDeficitPlan') {
      const result = computeZeroDeficitSizingPlan(req.nodes, req.edges, req.profile);
      const msg: DispatchWorkerResponse = { id: req.id, type: 'zeroDeficitPlan', result };
      self.postMessage(msg);
    }
  } catch (err) {
    const msg: DispatchWorkerResponse = {
      id: req.id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Worker simulation failed',
    };
    self.postMessage(msg);
  }
};
