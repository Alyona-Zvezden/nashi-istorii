import { test, expect, type BrowserContext, type Page } from '@playwright/test';

const origin = 'https://alyona-zvezden.github.io';
const home = origin + '/nashi-istorii/';
async function fixture(context: BrowserContext, blocked = false) {
  // Serve the production build on its actual hostname, with a stubbed external service.
  await context.route(origin + '/**', async route => {
    const url = new URL(route.request().url());
    const response = await context.request.get('http://127.0.0.1:48971' + url.pathname + url.search);
    await route.fulfill({ response });
  });
  await context.route('https://mc.yandex.ru/**', async route => {
    if (blocked) { await route.abort(); return; }
    await route.fulfill({ contentType: 'text/javascript', body: `
      const queued = window.ym.a || [];
      window.__metrikaCalls = [];
      window.ym = (...args) => window.__metrikaCalls.push(args);
      for (const args of queued) window.ym(...args);
    ` });
  });
}
async function calls(page: Page) {
  const frame = page.frames().find(frame => frame.url().includes('/analytics-frame.html'));
  return frame ? frame.evaluate(() => (window as any).__metrikaCalls || []) : [];
}
async function goals(page: Page) {
  return (await calls(page)).filter((call: any[]) => call[1] === 'reachGoal').map((call: any[]) => call[2]);
}

test('обычный браузер: открытие и Играть, без повторов при отрисовке и данных колоды', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await fixture(context);
    const page = await context.newPage();
    await page.goto(home + '?private=never-send#never-send');
    await expect.poll(() => goals(page)).toEqual(['game_open']);
    await page.getByRole('button', { name: 'Играть', exact: true }).click();
    await expect.poll(() => goals(page)).toEqual(['game_open', 'play_click']);
    await page.locator('[data-action="pick:childhood"]').click();
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
    await expect(page.locator('.toy-image').first()).toBeVisible();
    expect(await goals(page)).toEqual(['game_open', 'play_click']);
    const actual = await calls(page);
    expect(actual.every((call: any[]) => call[0] === 116265707)).toBe(true);
    const init = actual.find((call: any[]) => call[1] === 'init')[2];
    expect(init).toMatchObject({ defer: true, webvisor: false, clickmap: false, trackLinks: false, url: home, referrer: '' });
    expect(actual.find((call: any[]) => call[1] === 'hit')[2]).toBe(home);
    expect(JSON.stringify(actual)).not.toMatch(/never-send|private=|shownIds|sessionId|childhood/);
  } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close(); }
});

for (const mode of ['standalone', 'ios']) {
  test('установленная игра: отдельное событие запуска — ' + mode, async ({ browser }) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.addInitScript(mode => {
        if (mode === 'ios') Object.defineProperty(navigator, 'standalone', { value: true });
        else {
          const original = window.matchMedia.bind(window);
          window.matchMedia = query => query === '(display-mode: standalone)'
            ? ({ ...original(query), matches: true } as MediaQueryList) : original(query);
        }
      }, mode);
      await fixture(context);
      const page = await context.newPage();
      await page.goto(home);
      await expect.poll(() => goals(page)).toEqual(['game_open', 'shortcut_launch']);
      await page.getByRole('button', { name: 'Играть', exact: true }).click();
      await expect.poll(() => goals(page)).toEqual(['game_open', 'shortcut_launch', 'play_click']);
    } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close(); }
  });
}

test('заблокированная аналитика не мешает открывать вопросы', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await fixture(context, true);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(home);
    await page.getByRole('button', { name: 'Играть', exact: true }).click();
    await page.locator('[data-action="pick:childhood"]').click();
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
    await page.getByRole('button', { name: 'Случайный вопрос', exact: true }).click();
    await expect(page.locator('.question-text')).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close(); }
});

test('проверочная ссылка показывает сбой библиотеки, обычная игра не показывает диагностику', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await fixture(context, true);
    const page = await context.newPage();
    await page.goto(home + '?stats-check=1');
    await expect(page.getByRole('complementary', { name: 'Проверка статистики' })).toBeVisible();
    await expect(page.locator('[data-analytics-service]')).toContainText('не удалось загрузить Метрику');
    await page.getByRole('button', { name: 'Играть', exact: true }).click();
    await expect(page.locator('[data-analytics-event="play_click"]')).toContainText('ожидает отправки');
    await expect(page.getByRole('heading', { name: 'О чём поговорим?' })).toBeVisible();
    await page.goto(home);
    await expect(page.getByRole('complementary', { name: 'Проверка статистики' })).toHaveCount(0);
  } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close(); }
});

test('сторонний скрипт изолирован от DOM игры и постоянных хранилищ', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await fixture(context);
    await context.route('https://mc.yandex.ru/**', route => route.fulfill({ contentType: 'text/javascript', body: `
      window.__isolation = {};
      for (const [key, read] of Object.entries({
        parentDom: () => parent.document.title,
        parentDatabase: () => parent.indexedDB,
        localStorage: () => localStorage.length,
        database: () => indexedDB.open('should-not-open'),
        cache: () => caches,
      })) { try { read(); window.__isolation[key] = false; } catch { window.__isolation[key] = true; } }
      parent.postMessage({ type: 'navigate', url: 'https://untrusted.invalid/' }, '*');
    ` }));
    const page = await context.newPage();
    await page.goto(home);
    const iframe = page.locator('iframe[title="Счётчик статистики"]');
    await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
    await expect.poll(async () => {
      const frame = page.frames().find(frame => frame.url().includes('/analytics-frame.html'));
      return frame?.evaluate(() => (window as any).__isolation);
    }).toEqual({ parentDom: true, parentDatabase: true, localStorage: true, database: true, cache: true });
    expect(await page.evaluate(() => (window as any).ym)).toBeUndefined();
    expect(page.url()).toBe(home);
    await page.getByRole('button', { name: 'Играть', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'О чём поговорим?' })).toBeVisible();
  } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close(); }
});
