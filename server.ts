import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.join(__dirname, 'dist');

interface RoomNode {
  id: string;
  systemId: string;
  label: string;
  x: number;
  y: number;
  params: Record<string, number>;
  faultMode?: 'nominal' | 'derated' | 'tripped';
}

interface RoomEdge {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
  portType: string;
}

interface PeerInfo {
  peerId: string;
  name: string;
  color: string;
  selectedNodeId: string | null;
  ws: WebSocket;
}

interface CollabRoom {
  roomId: string;
  name: string;
  nodes: RoomNode[];
  edges: RoomEdge[];
  version: number;
  updatedAt: number;
  peers: Map<string, PeerInfo>;
}

const rooms = new Map<string, CollabRoom>();

const PEER_COLORS = ['#1d4ed8', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0369a1'];

function sanitizeRoomId(raw: unknown): string {
  const s = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 18);
  return s || 'GRID-1';
}

function getPresenceList(room: CollabRoom) {
  return Array.from(room.peers.values()).map((p) => ({
    peerId: p.peerId,
    name: p.name,
    color: p.color,
    selectedNodeId: p.selectedNodeId,
  }));
}

function broadcast(room: CollabRoom, payload: unknown, excludePeerId?: string) {
  const msg = JSON.stringify(payload);
  for (const [id, peer] of room.peers.entries()) {
    if (excludePeerId && id === excludePeerId) continue;
    if (peer.ws.readyState === WebSocket.OPEN) {
      try {
        peer.ws.send(msg);
      } catch {
        // Ignore broken sockets; close listener will prune.
      }
    }
  }
}

function cleanupEmptyRooms() {
  const cutoff = Date.now() - 1000 * 60 * 30;
  for (const [id, room] of rooms.entries()) {
    if (room.peers.size === 0 && room.updatedAt < cutoff) {
      rooms.delete(id);
    }
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, activeRooms: rooms.size });
});

// Serve hashed assets with immutable caching; never cache index.html so rebuilds never reference stale chunks.
app.use(
  '/assets',
  express.static(path.join(DIST_DIR, 'assets'), {
    maxAge: '1y',
    immutable: true,
    etag: true,
  }),
);
app.use(
  express.static(DIST_DIR, {
    index: false,
    maxAge: '1h',
    etag: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
      }
    },
  }),
);

// SPA fallback for client routes only; return 404 for missing asset/module files
app.use((req, res) => {
  if (req.path.startsWith('/assets/') || /\.(js|mjs|css|map|png|jpe?g|svg|webp|ico|woff2?)$/i.test(req.path)) {
    res.status(404).type('text/plain').send('Asset not found');
    return;
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/builder' });

wss.on('connection', (ws) => {
  let joinedRoomId: string | null = null;
  let joinedPeerId: string | null = null;

  ws.on('message', (rawBuf) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(rawBuf));
    } catch {
      return;
    }

    const type = String(msg.type ?? '');

    if (type === 'room:join') {
      const roomId = sanitizeRoomId(msg.roomId);
      const peerId = String(msg.peerId ?? `p-${Date.now()}-${Math.floor(Math.random() * 9999)}`).slice(0, 48);
      const name = String(msg.name ?? 'Engineer').slice(0, 32);

      let room = rooms.get(roomId);
      if (!room) {
        const initNodes = Array.isArray(msg.nodes) ? (msg.nodes as RoomNode[]) : [];
        const initEdges = Array.isArray(msg.edges) ? (msg.edges as RoomEdge[]) : [];
        room = {
          roomId,
          name: String(msg.topologyName ?? 'Shared Dispatch').slice(0, 80),
          nodes: initNodes.slice(0, 80),
          edges: initEdges.slice(0, 200),
          version: 1,
          updatedAt: Date.now(),
          peers: new Map(),
        };
        rooms.set(roomId, room);
      }

      const color = PEER_COLORS[room.peers.size % PEER_COLORS.length];
      room.peers.set(peerId, { peerId, name, color, selectedNodeId: null, ws });
      room.updatedAt = Date.now();
      joinedRoomId = roomId;
      joinedPeerId = peerId;

      ws.send(
        JSON.stringify({
          type: 'room:state',
          roomId,
          version: room.version,
          topologyName: room.name,
          nodes: room.nodes,
          edges: room.edges,
          peers: getPresenceList(room),
        }),
      );
      broadcast(room, { type: 'presence:update', peers: getPresenceList(room) }, peerId);
      return;
    }

    if (!joinedRoomId || !joinedPeerId) return;
    const room = rooms.get(joinedRoomId);
    if (!room) return;
    room.updatedAt = Date.now();

    if (type === 'node:upsert' && msg.node && typeof msg.node === 'object') {
      const node = msg.node as RoomNode;
      if (typeof node.id !== 'string') return;
      const idx = room.nodes.findIndex((n) => n.id === node.id);
      if (idx >= 0) room.nodes[idx] = node;
      else if (room.nodes.length < 80) room.nodes.push(node);
      room.version += 1;
      broadcast(room, { type: 'node:upsert', node, version: room.version, by: joinedPeerId }, joinedPeerId);
      return;
    }

    if (type === 'node:delete' && typeof msg.nodeId === 'string') {
      const nodeId = msg.nodeId;
      room.nodes = room.nodes.filter((n) => n.id !== nodeId);
      room.edges = room.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId);
      room.version += 1;
      broadcast(room, { type: 'node:delete', nodeId, version: room.version, by: joinedPeerId }, joinedPeerId);
      return;
    }

    if (type === 'edge:upsert' && msg.edge && typeof msg.edge === 'object') {
      const edge = msg.edge as RoomEdge;
      if (typeof edge.id !== 'string') return;
      const idx = room.edges.findIndex((e) => e.id === edge.id);
      if (idx >= 0) room.edges[idx] = edge;
      else if (room.edges.length < 200) room.edges.push(edge);
      room.version += 1;
      broadcast(room, { type: 'edge:upsert', edge, version: room.version, by: joinedPeerId }, joinedPeerId);
      return;
    }

    if (type === 'edge:delete' && typeof msg.edgeId === 'string') {
      const edgeId = msg.edgeId;
      room.edges = room.edges.filter((e) => e.id !== edgeId);
      room.version += 1;
      broadcast(room, { type: 'edge:delete', edgeId, version: room.version, by: joinedPeerId }, joinedPeerId);
      return;
    }

    if (type === 'topology:replace' && Array.isArray(msg.nodes) && Array.isArray(msg.edges)) {
      room.nodes = (msg.nodes as RoomNode[]).slice(0, 80);
      room.edges = (msg.edges as RoomEdge[]).slice(0, 200);
      if (typeof msg.topologyName === 'string') room.name = msg.topologyName.slice(0, 80);
      room.version += 1;
      broadcast(
        room,
        {
          type: 'topology:replace',
          topologyName: room.name,
          nodes: room.nodes,
          edges: room.edges,
          version: room.version,
          by: joinedPeerId,
        },
        joinedPeerId,
      );
      return;
    }

    if (type === 'presence:select') {
      const peer = room.peers.get(joinedPeerId);
      if (peer) {
        peer.selectedNodeId = typeof msg.selectedNodeId === 'string' ? msg.selectedNodeId : null;
        broadcast(room, { type: 'presence:update', peers: getPresenceList(room) });
      }
      return;
    }

    if (type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong' }));
    }
  });

  ws.on('close', () => {
    if (!joinedRoomId || !joinedPeerId) return;
    const room = rooms.get(joinedRoomId);
    if (!room) return;
    room.peers.delete(joinedPeerId);
    room.updatedAt = Date.now();
    broadcast(room, { type: 'presence:update', peers: getPresenceList(room) });
    cleanupEmptyRooms();
  });
});

// Low-frequency sweep only every 10 minutes
const sweepTimer = setInterval(cleanupEmptyRooms, 1000 * 60 * 10);
sweepTimer.unref?.();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Urja Lab server listening on http://0.0.0.0:${PORT}`);
});
