# 0004: Real-time sync with change notifications over WebSockets

**Status:** accepted, December 2026

## Context

Flatmates use the app on their own phones at the same time. When Anna adds the groceries, Ben's balance should update without a reload.

## Decision

Each open WG page keeps one WebSocket to `/api/wgs/:id/live`. After a write, the API publishes a small event naming what changed (`expenses`, `balances`, `chores`, `members`). The client then refetches those parts over the normal REST API.

- **Notifications, not data.** Events carry no amounts or names, so the socket needs no access checks of its own beyond membership on connect, and REST stays the single source of truth.
- **Missed events are harmless.** After a reconnect (exponential backoff, 1 to 30 s) the client refetches everything.
- **In-process hub.** Events go through an `EventEmitter` inside the one API instance.

## Why not PostgreSQL LISTEN/NOTIFY

It would let several API instances share events, but it needs a connection held open permanently. On Neon's free plan, an open connection keeps the database compute from scaling to zero and would use up the monthly compute hours. The app runs as one instance, so the hub stays in-process behind a small interface (`WgEventHub`) that could be swapped for LISTEN/NOTIFY without touching the routes.

## Consequences

- Updates arrive within milliseconds on a single instance.
- Scaling to several instances needs the swap described above.
- A 25 s ping keeps proxies (such as Render's) from dropping idle sockets.
