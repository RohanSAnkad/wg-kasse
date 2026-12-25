import { EventEmitter } from 'node:events';

export interface WgEvent {
  type: 'changed';
  /** Which parts of the WG changed, so clients refetch only what they need. */
  topics: Topic[];
}
export type Topic = 'expenses' | 'balances' | 'members' | 'chores';

/**
 * In-process publish/subscribe per WG.
 *
 * The app runs as a single instance (see docs/decisions/0004-realtime-sync.md). Running several
 * instances would need a shared channel such as PostgreSQL LISTEN/NOTIFY behind this same
 * interface; routes would not change.
 */
export class WgEventHub {
  private readonly emitter = new EventEmitter().setMaxListeners(0);

  publish(wgId: string, topics: Topic[]): void {
    this.emitter.emit(wgId, { type: 'changed', topics } satisfies WgEvent);
  }

  subscribe(wgId: string, listener: (event: WgEvent) => void): () => void {
    this.emitter.on(wgId, listener);
    return () => this.emitter.off(wgId, listener);
  }

  listenerCount(wgId: string): number {
    return this.emitter.listenerCount(wgId);
  }
}
