import config from './config.json';
import { createTracker, type AnalyticsEvent } from './tracker';
import { createDiagnostics } from './diagnostics';

const counterId = Number(config.counterId);
const enabled = Number.isSafeInteger(counterId) && counterId > 0
  && location.hostname === 'alyona-zvezden.github.io' && location.pathname === '/nashi-istorii/';
const diagnostics = createDiagnostics(enabled);
let frame: HTMLIFrameElement | undefined;

// Vendor code runs in an opaque sandbox, never in the game's window/origin.
function initialize(): Promise<void> {
  diagnostics?.service('загружаем изолированный счётчик…');
  return new Promise((resolve, reject) => {
    frame?.remove();
    const isolated = document.createElement('iframe');
    frame = isolated;
    isolated.hidden = true;
    isolated.title = 'Счётчик статистики';
    isolated.sandbox.add('allow-scripts');
    isolated.referrerPolicy = 'no-referrer';
    isolated.allow = "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'";
    const failed = () => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      isolated.remove();
      diagnostics?.service('не удалось загрузить Метрику: адрес недоступен, заблокирован или не ответил за 10 секунд');
      reject(new Error('Analytics unavailable'));
    };
    const receive = (event: MessageEvent) => {
      if (event.source !== isolated.contentWindow || event.origin !== 'null') return;
      if (event.data?.type === 'nashi:analytics-ready') {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        diagnostics?.service('изолированная библиотека Метрики загружена');
        resolve();
      } else if (event.data?.type === 'nashi:analytics-error') failed();
    };
    const timer = setTimeout(failed, 10000);
    window.addEventListener('message', receive);
    isolated.onload = () => isolated.contentWindow?.postMessage({
      type: 'nashi:analytics-init', counterId,
      pageUrl: 'https://alyona-zvezden.github.io/nashi-istorii/',
    }, '*'); // Opaque sandbox has no targetable origin; source is checked on receipt.
    isolated.onerror = failed;
    isolated.src = import.meta.env.BASE_URL + 'analytics-frame.html';
    document.body.append(isolated);
  });
}

window.addEventListener('message', event => {
  if (!diagnostics || !frame || event.source !== frame.contentWindow || event.origin !== 'null') return;
  const data = event.data;
  if (data?.type === 'nashi:analytics-callback'
    && ['game_open', 'play_click', 'shortcut_launch'].includes(data.goal)) {
    diagnostics.event(data.goal, 'обратный вызов Метрики получен');
  }
});

const tracker = enabled ? createTracker({
  online: () => navigator.onLine,
  initialize,
  send: goal => {
    diagnostics?.event(goal, 'передано изолированному счётчику');
    frame?.contentWindow?.postMessage({ type: 'nashi:analytics-goal', goal }, '*');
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
  if (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true) {
    track('shortcut_launch');
  }
  window.addEventListener('online', () => void tracker.flush());
}
