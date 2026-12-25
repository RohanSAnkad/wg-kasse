# 0005: Offline-first with a persisted cache and an idempotent outbox

**Status:** accepted, December 2026

## Context

Shopping happens in supermarket basements and on the U-Bahn, where there is often no signal. Adding the receipt should work there and sync later, without duplicates.

## Decision

Three small parts instead of a sync framework:

1. **App shell:** a hand-written service worker (`apps/web/public/sw.js`) serves the cached page when offline, network first so new deploys show up at once. Hashed assets are cached on first use.
2. **Last known data:** the TanStack Query cache is persisted to `localStorage` for a week, so balances, expenses and chores show offline.
3. **Writes:** a new expense gets a UUID on the phone before it is sent. If the request fails for lack of network, it goes into an outbox in `localStorage` and shows as "waiting to sync". The outbox is flushed when the browser comes back online and whenever the live connection reconnects.

The API accepts the client's id and makes the insert idempotent (`ON CONFLICT DO NOTHING`, then return the stored row). A request that reached the server but whose response was lost can be sent again safely. An id already used in another WG is refused with 409.

## Why not a CRDT (Yjs, Automerge)

Expenses are append-mostly records, not a shared document edited character by character. Conflicts are rare and simple, and the server must stay the authority for balances. A CRDT would add a large dependency and its own storage format for little gain.

## Scope and limits

- Offline covers adding expenses, the most common action. Edits, deletes, settlements and chores need a connection, and the UI says when you are offline.
- Entries the server rejects (for example after being removed from a WG) are dropped from the outbox and reported, since retrying would fail forever.
- The outbox is cleared on logout, so a shared device never sends one user's queue as another.
