import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

type Topic = 'expenses' | 'balances' | 'members' | 'chores';
const queryKeyFor: Record<Topic, string> = {
  expenses: 'expenses',
  balances: 'balances',
  members: 'wg',
  chores: 'chores',
};
const ALL_TOPICS = Object.keys(queryKeyFor) as Topic[];

/** Backoff for reconnects: 1 s, 2 s, 4 s … capped at 30 s. */
export const reconnectDelay = (attempt: number) => Math.min(30_000, 1000 * 2 ** attempt);

/**
 * Keeps a WebSocket open to the WG and refetches whatever another flatmate changed.
 * After a reconnect it refetches everything, since events may have been missed meanwhile.
 */
export function useLiveUpdates(wgId: string): boolean {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const invalidate = (topics: Topic[]) =>
      topics.forEach((topic) =>
        queryClient.invalidateQueries({ queryKey: [queryKeyFor[topic], wgId] }),
      );

    const open = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${window.location.host}/api/wgs/${wgId}/live`);
      socket.onmessage = (message) => {
        const event = JSON.parse(String(message.data)) as { type: string; topics?: Topic[] };
        if (event.type === 'ready') {
          if (attempt > 0) invalidate(ALL_TOPICS);
          attempt = 0;
          setConnected(true);
        } else if (event.type === 'changed' && event.topics) {
          invalidate(event.topics);
        }
      };
      socket.onclose = (event) => {
        setConnected(false);
        // 4401/4403: not allowed, so retrying would not help.
        if (stopped || event.code === 4401 || event.code === 4403) return;
        timer = setTimeout(open, reconnectDelay(attempt));
        attempt += 1;
      };
    };

    open();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, [wgId, queryClient]);

  return connected;
}
