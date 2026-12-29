(() => {
  'use strict';
  if (parent === window) return;
  const goals = new Set(['game_open', 'play_click', 'shortcut_launch']);
  const sent = new Set();
  let counterId = 0;
  let ready = false;
  function report(type, extra = {}) { parent.postMessage({ type, ...extra }, '*'); }
  window.addEventListener('message', event => {
    if (event.source !== parent) return;
    const data = event.data;
    if (data?.type === 'nashi:analytics-init' && !counterId) {
      if (!Number.isSafeInteger(data.counterId) || data.counterId <= 0
        || data.pageUrl !== 'https://alyona-zvezden.github.io/nashi-istorii/') return;
      counterId = data.counterId;
      const queued = function () { (queued.a ??= []).push(arguments); };
      queued.l = Date.now();
      window.ym = queued;
      queued(counterId, 'init', {
        defer: true, webvisor: false, clickmap: false, trackLinks: false,
        accurateTrackBounce: false, trackHash: false, sendTitle: false,
        url: data.pageUrl, referrer: '',
      });
      const tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;
      tag.onerror = () => report('nashi:analytics-error');
      tag.onload = () => {
        window.ym(counterId, 'hit', data.pageUrl, { title: 'Сближение', referer: '' });
        ready = true;
        report('nashi:analytics-ready');
      };
      document.head.append(tag);
    } else if (data?.type === 'nashi:analytics-goal' && ready && goals.has(data.goal) && !sent.has(data.goal)) {
      sent.add(data.goal);
      window.ym(counterId, 'reachGoal', data.goal, {}, () => report('nashi:analytics-callback', { goal: data.goal }));
    }
  });
})();
