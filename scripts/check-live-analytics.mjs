import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const browser = await chromium.launch();
const context = await browser.newContext({ serviceWorkers: 'block' });
const page = await context.newPage();
if (process.env.ANALYTICS_CANDIDATE_DIR) {
  const root = resolve(process.env.ANALYTICS_CANDIDATE_DIR);
  await context.route('https://alyona-zvezden.github.io/**', async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith('/nashi-istorii/')) return route.abort();
    const file = resolve(root, decodeURIComponent(url.pathname.slice('/nashi-istorii/'.length)) || 'index.html');
    if (!file.startsWith(root + sep)) return route.abort();
    try {
      const body = await readFile(file);
      const contentType = ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp' })[extname(file)] || 'application/octet-stream';
      await route.fulfill({ contentType, body });
    } catch { await route.fulfill({ status: 404, body: 'Not found' }); }
  });
}
const results = [];
const knownGoals = new Set(['game_open', 'play_click', 'shortcut_launch']);
function detail(raw, postData) {
  const url = new URL(raw);
  const pageUrl = url.searchParams.get('page-url') || new URLSearchParams(postData || '').get('page-url') || '';
  const goal = [...knownGoals].find(name => pageUrl.endsWith('/' + name));
  return { host: url.hostname, path: url.pathname, ...(goal ? { goal } : {}) };
}
page.on('response', response => {
  if (/^https:\/\/mc\.yandex\.(ru|com)\//.test(response.url())) {
    const result = { ...detail(response.url(), response.request().postData()), status: response.status() };
    results.push(result);
    console.log(JSON.stringify(result));
  }
});
page.on('requestfailed', request => {
  if (/^https:\/\/mc\.yandex\.(ru|com)\//.test(request.url())) {
    console.log(JSON.stringify({ ...detail(request.url()), failed: request.failure()?.errorText }));
  }
});
try {
  await page.goto('https://alyona-zvezden.github.io/nashi-istorii/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Играть', exact: true }).click();
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline && !['game_open', 'play_click'].every(goal => results.some(r => r.goal === goal && r.status >= 200 && r.status < 300))) {
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  console.log('release=' + await page.locator('meta[name="app-release"]').getAttribute('content'));
  for (const goal of ['game_open', 'play_click']) {
    if (!results.some(r => r.goal === goal && r.status >= 200 && r.status < 300)) throw new Error('No successful live response for ' + goal);
  }
  console.log('Live Metrika transport accepted both test goals. Report processing is separate.');
} finally { await context.close(); await browser.close(); }
