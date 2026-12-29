import config from './config.json';
import { createTracker } from './tracker';
import { createDiagnostics } from './diagnostics';
import type { AnalyticsEvent } from './tracker';

type Metrika = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
const analyticsWindow = window as Window & { ym?: Metrika };
const counterId = Number(config.counterId);
const enabled = Number.isSafeInteger(counterId) && counterId > 0
  && location.hostname === 'alyona-zvezden.github.io'
  && location.pathname === '/nashi-istorii/';
const diagnostics = createDiagnostics(enabled);

function initialize(): Promise<void> {
  diagnostics?.service('загружаем библиотеку Метрики…');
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
      diagnostics?.service('не удалось загрузить Метрику: адрес недоступен, заблокирован или не ответил за 10 секунд');
      clearTimeout(timer);
      script.remove();
      if (analyticsWindow.ym === queued) delete analyticsWindow.ym;
      reject(new Error('Analytics unavailable'));
    };
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timer);
      diagnostics?.service('библиотека Метрики загружена');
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
  send: event => {
    if (!diagnostics) { analyticsWindow.ym?.(counterId, 'reachGoal', event); return; }
    diagnostics.event(event, 'передано библиотеке, ожидаем ответ…');
    const timer = setTimeout(() => diagnostics.event(event, 'нет подтверждения от счётчика за 15 секунд'), 15000);
    analyticsWindow.ym?.(counterId, 'reachGoal', event, {}, () => {
      clearTimeout(timer);
      diagnostics.event(event, 'обратный вызов Метрики получен');
    });
  },
}) : undefined;

function track(event: AnalyticsEvent) {
  diagnostics?.event(event, navigator.onLine ? 'ожидает отправки' : 'ожидает интернета');
  tracker?.track(event);
}
export function trackPlay() { track('play_click'); }

if (tracker) {
  if (!navigator.onLine) diagnostics?.service('нет интернета');
  track('game_open');
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (matchMedia('(display-mode: standalone)').matches || iosStandalone === true) {
    track('shortcut_launch');
  }
  window.addEventListener('online', () => void tracker.flush());
}
