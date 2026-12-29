export type AuthChannelMessage =
  | { type: 'logout' }
  | { type: 'session-invalidated' }
  | { type: 'authenticated' }
  | { type: 'refresh-cooldown'; until: number; status: number };

const CHANNEL_NAME = 'devlab-auth';

type Listener = (message: AuthChannelMessage) => void;

let channel: BroadcastChannel | null = null;
const listeners = new Set<Listener>();

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<AuthChannelMessage>) => {
      if (!event.data || typeof event.data !== 'object' || !('type' in event.data)) {
        return;
      }
      for (const listener of listeners) {
        listener(event.data);
      }
    };
  }
  return channel;
}

export function publishAuthEvent(message: AuthChannelMessage): void {
  getChannel()?.postMessage(message);
}

export function subscribeAuthEvents(listener: Listener): () => void {
  getChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function withRefreshLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) {
    return work();
  }
  return locks.request('devlab-auth-refresh', work);
}
