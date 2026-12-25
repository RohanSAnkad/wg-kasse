import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assertMember } from '../access.js';
import type { Db } from '../db/client.js';
import type { WgEventHub } from '../realtime.js';

const HEARTBEAT_MS = 25_000;

/**
 * WebSocket that tells clients when something in a WG changed. It carries no data itself:
 * clients refetch over the normal REST API, so access checks live in one place.
 */
export async function liveRoutes(app: FastifyInstance, { db, hub }: { db: Db; hub: WgEventHub }) {
  app.get('/api/wgs/:wgId/live', { websocket: true }, async (socket, request) => {
    const parsed = z.object({ wgId: z.string().uuid() }).safeParse(request.params);
    if (!parsed.success || !request.user) {
      socket.close(4401, 'unauthorized');
      return;
    }
    const { wgId } = parsed.data;
    try {
      await assertMember(db, wgId, request.user.id);
    } catch {
      socket.close(4403, 'forbidden');
      return;
    }

    const unsubscribe = hub.subscribe(wgId, (event) => socket.send(JSON.stringify(event)));
    // Keeps proxies from closing idle connections.
    const heartbeat = setInterval(() => socket.ping(), HEARTBEAT_MS);
    socket.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
    socket.send(JSON.stringify({ type: 'ready' }));
  });
}
