import { describe, it, expect, vi } from 'vitest';
import { createTracker } from '../../src/analytics/tracker';

describe('analytics isolation and delivery', () => {
  it('initializes once and counts each metric once despite concurrent calls', async () => {
    let ready!: () => void;
    const initialize = vi.fn(() => new Promise<void>(resolve => { ready = resolve; }));
    const send = vi.fn();
    const tracker = createTracker({ online: () => true, initialize, send });
    tracker.track('game_open');
    tracker.track('shortcut_launch');
    tracker.track('play_click');
    tracker.track('game_open');
    ready();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    tracker.track('play_click');
    await tracker.flush();
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(send.mock.calls).toEqual([['game_open'], ['shortcut_launch'], ['play_click']]);
  });

  it('does not request the service offline; delivers pending metrics on reconnection', async () => {
    let online = false;
    const initialize = vi.fn(async () => {}), send = vi.fn();
    const tracker = createTracker({ online: () => online, initialize, send });
    tracker.track('game_open');
    tracker.track('play_click');
    expect(initialize).not.toHaveBeenCalled();
    online = true;
    await tracker.flush();
    expect(send.mock.calls).toEqual([['game_open'], ['play_click']]);
  });

  it('handles a blocked service without rejecting, and can retry later', async () => {
    const initialize = vi.fn().mockRejectedValueOnce(new Error('blocked')).mockResolvedValue(undefined);
    const send = vi.fn();
    const tracker = createTracker({ online: () => true, initialize, send });
    tracker.track('game_open');
    await vi.waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
    expect(send).not.toHaveBeenCalled();
    await tracker.flush();
    expect(send.mock.calls).toEqual([['game_open']]);
  });
});
