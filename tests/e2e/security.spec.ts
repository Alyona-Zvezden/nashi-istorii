import { test, expect } from '@playwright/test';

test('CSP блокирует внедрённый скрипт, внешнюю загрузку и утечку через fetch', async ({ page }) => {
  const external: string[] = [];
  await page.context().route('https://untrusted.invalid/**', async route => {
    external.push(route.request().url());
    await route.abort();
  });
  await page.goto('./?message=%3Cimg%20src=x%20onerror=alert(1)%3E');
  await page.evaluate(() => {
    (window as any).__violations = [];
    document.addEventListener('securitypolicyviolation', event => (window as any).__violations.push(event.blockedURI));
    const inline = document.createElement('script');
    inline.textContent = 'window.__injected=true';
    document.body.append(inline);
    const remote = document.createElement('script');
    remote.src = 'https://untrusted.invalid/script.js';
    document.body.append(remote);
  });
  await expect.poll(() => page.evaluate(() => (window as any).__violations.length)).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => (window as any).__injected)).toBeUndefined();
  expect(await page.evaluate(async () => {
    try { await fetch('https://untrusted.invalid/leak'); return false; } catch { return true; }
  })).toBe(true);
  expect(external).toEqual([]);
  await expect(page.getByRole('heading', { name: 'Сближение', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Играть', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'О чём поговорим?' })).toBeVisible();
});

test('политика запрещает объекты, подмену базового адреса и отправку форм', async ({ page }) => {
  await page.goto('./');
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(policy).toContain("script-src 'self';");
  expect(policy).not.toContain('unsafe-eval');
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("base-uri 'none'");
  expect(policy).toContain("form-action 'none'");
  await page.evaluate(() => {
    const base = document.createElement('base');
    base.href = 'https://untrusted.invalid/';
    document.head.append(base);
  });
  expect(await page.evaluate(() => document.baseURI)).toContain('/nashi-istorii/');
  expect(await page.evaluate(() => document.baseURI)).not.toContain('untrusted.invalid');
});

test('PWA автономно отдаёт служебную страницу изоляции отдельно от игры', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.locator('.page[data-offline-ready="true"]')).toBeVisible();
  await context.setOffline(true);
  await page.goto('./analytics-frame.html');
  await expect(page).toHaveTitle('Статистика Сближения');
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("frame-src 'none'");
  expect(await page.evaluate(() => (window as any).ym)).toBeUndefined();
});
