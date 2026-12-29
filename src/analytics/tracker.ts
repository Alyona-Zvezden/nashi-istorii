export type AnalyticsEvent = 'game_open' | 'play_click' | 'shortcut_launch';

export interface AnalyticsTransport {
  online(): boolean;
  initialize(): Promise<void>;
  send(event: AnalyticsEvent): void;
}

// Three events at most per document. No game state, answers or persistent queue.
export function createTracker(transport: AnalyticsTransport) {
  const pending = new Set<AnalyticsEvent>();
  const sent = new Set<AnalyticsEvent>();
  let initializing: Promise<void> | undefined;
  let initialized = false;
  let flushing = false;
  async function flush() {
    if (flushing || !transport.online() || !pending.size) return;
    flushing = true;
    try {
      if (!initialized) {
        initializing ??= transport.initialize();
        await initializing;
        initialized = true;
      }
      for (const event of pending) {
        if (!transport.online()) break;
        transport.send(event);
        sent.add(event);
        pending.delete(event);
      }
    } catch {
      // Analytics must never affect playing or saving. Retry on the next online event.
      if (!initialized) initializing = undefined;
    } finally { flushing = false; }
  }
  return {
    track(event: AnalyticsEvent) {
      if (sent.has(event)) return;
      pending.add(event);
      void flush();
    },
    flush,
  };
}
