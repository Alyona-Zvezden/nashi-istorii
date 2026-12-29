import config from './config.json';
import { createTracker } from './tracker';

type Metrika = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
const analyticsWindow = window as Window & { ym?: Metrika };
const counterId = Number(config.counterId);
const enabled = Number.isSafeInteger(counterId) && counterId > 0
  && location.hostname === 'alyona-zvezden.github.io'
  && location.pathname === '/nashi-istorii/';

function initialize(): Promise<void> {
  return new Promise((resolve, reject) => {
    const queued: Metrika = (...args) => { (queued.a ??= []).push(args); };
    queued.l = Date.now();
    analyticsWindow.ym = queued;
    // Disable automatic view: explicitly send one sanitized application URL.
    queued(counterId, 'init', {
      defer: true, webvisor: false, clickmap: false, trackLinks: false,
      accurateTrackBounce: false, trackHash: false, sendTitle: false,
      url: location.origin + '/nashi-istorii/', referrer: '',
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;
    const timer = setTimeout(() => failed(), 10000);
    const failed = () => {
      clearTimeout(timer);
      script.remove();
      if (analyticsWindow.ym === queued) delete analyticsWindow.ym;
      reject(new Error('Analytics unavailable'));
    };
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timer);
      analyticsWindow.ym?.(counterId, 'hit', location.origin + '/nashi-istorii/', {
        title: 'Сближение', referer: '',
      });
      resolve();
    };
    document.head.append(script);
  });
}

const tracker = enabled ? createTracker({
  online: () => navigator.onLine,
  initialize,
  send: event => { analyticsWindow.ym?.(counterId, 'reachGoal', event); },
}) : undefined;

export function trackPlay() { tracker?.track('play_click'); }

if (tracker) {
  tracker.track('game_open');
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (matchMedia('(display-mode: standalone)').matches || iosStandalone === true) {
    tracker.track('shortcut_launch');
  }
  window.addEventListener('online', () => void tracker.flush());
}
