import type { AnalyticsEvent } from './tracker';

export function createDiagnostics(enabled: boolean) {
  if (!new URLSearchParams(location.search).has('stats-check')) return undefined;
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label', 'Проверка статистики');
  panel.style.cssText = 'padding:16px;margin:12px;border:2px solid #789887;border-radius:12px;background:#fff;color:#29352f;font:16px/1.5 system-ui;overflow-wrap:anywhere';
  const heading = document.createElement('strong');
  heading.textContent = 'Проверка статистики · версия ' + __BUILD_ID__.slice(0, 7);
  panel.append(heading);
  const service = document.createElement('p');
  service.textContent = enabled ? 'Счётчик: ожидаем подключения' : 'Счётчик выключен для этого адреса';
  service.setAttribute('data-analytics-service', '');
  panel.append(service);
  const labels: Record<AnalyticsEvent, string> = {
    game_open: 'Открытие игры', play_click: 'Кнопка «Играть»', shortcut_launch: 'Запуск с ярлыка',
  };
  const rows = new Map<AnalyticsEvent, HTMLElement>();
  for (const event of Object.keys(labels) as AnalyticsEvent[]) {
    const row = document.createElement('p');
    row.style.margin = '4px 0';
    row.dataset.analyticsEvent = event;
    row.textContent = labels[event] + ': пока не было';
    panel.append(row); rows.set(event, row);
  }
  const hint = document.createElement('p');
  hint.textContent = 'Нажми «Играть» ниже. Панель проверяет вызов счётчика; появление данных в отчёте — отдельный этап. Здесь не записываются вопросы и ответы.';
  panel.append(hint);
  document.body.prepend(panel);
  return {
    service(message: string) { service.textContent = 'Счётчик: ' + message; },
    event(event: AnalyticsEvent, message: string) { rows.get(event)!.textContent = labels[event] + ': ' + message; },
  };
}
