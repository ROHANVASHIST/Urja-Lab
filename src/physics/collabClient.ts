import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';

export interface CollabPeer {
  peerId: string;
  name: string;
  color: string;
  selectedNodeId: string | null;
}

export type CollabStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type CollabInboundEvent =
  | {
      type: 'room:state';
      roomId: string;
      version: number;
      topologyName: string;
      nodes: BuilderNodeRecord[];
      edges: BuilderEdgeRecord[];
      peers: CollabPeer[];
    }
  | { type: 'presence:update'; peers: CollabPeer[] }
  | { type: 'node:upsert'; node: BuilderNodeRecord; version: number }
  | { type: 'node:delete'; nodeId: string; version: number }
  | { type: 'edge:upsert'; edge: BuilderEdgeRecord; version: number }
  | { type: 'edge:delete'; edgeId: string; version: number }
  | {
      type: 'topology:replace';
      topologyName: string;
      nodes: BuilderNodeRecord[];
      edges: BuilderEdgeRecord[];
      version: number;
    };

/**
 * Opt-in WebSocket client for multi-user Builder grid dispatch rooms.
 * Never auto-connects on boot and caps reconnect attempts to avoid proxy rate-limits.
 */
export class BuilderCollabClient {
  private ws: WebSocket | null = null;
  private peerId = `peer-${Math.random().toString(36).slice(2, 10)}`;
  private roomId = '';
  private name = 'Engineer';
  private retryCount = 0;
  private readonly maxRetries = 2;
  private retryTimer: number | null = null;
  private manuallyClosed = false;
  private onEvent: (ev: CollabInboundEvent) => void;
  private onStatus: (status: CollabStatus, detail?: string) => void;

  constructor(
    onEvent: (ev: CollabInboundEvent) => void,
    onStatus: (status: CollabStatus, detail?: string) => void,
  ) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
  }

  getPeerId(): string {
    return this.peerId;
  }

  connect(
    roomId: string,
    name: string,
    seed: { topologyName: string; nodes: BuilderNodeRecord[]; edges: BuilderEdgeRecord[] },
  ) {
    this.disconnect();
    this.manuallyClosed = false;
    this.retryCount = 0;
    this.roomId = roomId.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 18) || 'GRID-1';
    this.name = name.trim().slice(0, 32) || 'Engineer';
    this.openSocket(seed);
  }

  private openSocket(seed: {
    topologyName: string;
    nodes: BuilderNodeRecord[];
    edges: BuilderEdgeRecord[];
  }) {
    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/builder`;
    this.onStatus('connecting');

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.retryCount = 0;
        this.onStatus('connected');
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: this.roomId,
            peerId: this.peerId,
            name: this.name,
            topologyName: seed.topologyName,
            nodes: seed.nodes,
            edges: seed.edges,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as CollabInboundEvent | { type: 'pong' };
          if (data.type === 'pong') return;
          this.onEvent(data);
        } catch {
          // Ignore malformed payloads.
        }
      };

      ws.onerror = () => {
        // onclose will handle retry policy cleanly.
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.manuallyClosed) {
          this.onStatus('disconnected');
          return;
        }
        if (this.retryCount < this.maxRetries) {
          this.retryCount += 1;
          const delayMs = 2500 * this.retryCount;
          this.onStatus('connecting', `Reconnecting (${this.retryCount}/${this.maxRetries})…`);
          this.retryTimer = window.setTimeout(() => this.openSocket(seed), delayMs);
        } else {
          this.onStatus('error', 'Live server unavailable');
        }
      };
    } catch {
      this.onStatus('error', 'WebSocket blocked');
    }
  }

  sendTopologyReplace(topologyName: string, nodes: BuilderNodeRecord[], edges: BuilderEdgeRecord[]) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'topology:replace',
        topologyName,
        nodes,
        edges,
      }),
    );
  }

  sendSelection(selectedNodeId: string | null) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'presence:select', selectedNodeId }));
  }

  disconnect() {
    this.manuallyClosed = true;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors.
      }
      this.ws = null;
    }
    this.onStatus('disconnected');
  }
}
