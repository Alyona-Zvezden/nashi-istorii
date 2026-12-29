import './ui/style.css';
import { trackPlay } from './analytics/browser';
import { ORNAMENTS } from './ui/ornaments';
import { THEMES, QUESTIONS, available, themeAvailable, createSession, transition, validateSession, migrateSession, randomIndex, type Session, type Action, type ThemeId } from './domain/game';
import { readRaw, commitRaw, fingerprint } from './storage/database';

const app = document.querySelector<HTMLDivElement>('#app')!;
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]!));
let session: Session | undefined;
let key = fingerprint({});
let welcome = true;
let resume = false, invalid = false, ended = false, busy = false, spinning = false;
let error = '', offline = 'Готовим игру для работы без интернета', ready = false, update = false;
let pending: { candidate?: Session; after: () => void } | null = null;
let registration: ServiceWorkerRegistration | undefined;
let offlinePreparing = false;

const sync = 'BroadcastChannel' in window ? new BroadcastChannel(__DB_NAME__) : null;
const dialog = document.createElement('dialog');
document.body.append(dialog);

function release(s: Session | undefined) { return s ? { formatVersion: 1, sessionId: s.sessionId, buildId: s.buildId } : undefined; }
function button(label: string, action: string, cls = 'secondary', disabled = false) {
  return '<button class="' + cls + '" data-action="' + action + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
}
function fresh() { return createSession(__BUILD_ID__, crypto.randomUUID()); }
function render() {
  const phase = session?.phase || 'theme';
  const theme = THEMES.find(t => t.id === session?.themeId);
  const ornament = theme ? ORNAMENTS[theme.id] : undefined;
  const disabled = busy || spinning || !!error;
  let content = '';
  if (welcome) {
    content = '<section class="welcome-screen"><p class="season-label">НОВОГОДНИЕ ВСТРЕЧИ</p><img class="welcome-logo holiday-hero" src="' + import.meta.env.BASE_URL + 'images/two-snowmen-welcome.png" alt="Два снеговика смотрят друг на друга, мандарины и еловые ветки"><h1 tabindex="-1">Сближение</h1><p class="welcome-message">Цени время, проведённое вместе.<br>Узнавай больше о тех, кто рядом.</p>' + button('Играть','enter','primary welcome-play',disabled) + '</section>';
  } else if (invalid) {
    content = '<section class="rest-card"><div class="story-symbol"><img src="' + import.meta.env.BASE_URL + 'images/two-snowmen-logo.png" alt=""></div><h1 tabindex="-1">Сохранение недоступно</h1><p>Не удалось прочитать сохранённую игру. Она не была удалена. Можно попробовать ещё раз или явно начать новую.</p><div class="stack">' + button('Попробовать снова','reload','primary') + button('Начать новую игру','new') + '</div></section>';
  } else if (resume) {
    content = '<section class="rest-card"><div class="story-symbol"><img src="' + import.meta.env.BASE_URL + 'images/two-snowmen-logo.png" alt=""></div><p class="eyebrow">ВРЕМЯ ДРУГ ДЛЯ ДРУГА</p><h1 tabindex="-1">Продолжим разговор?</h1><p>Твоя игра здесь. Вернись к тому вопросу, на котором остановился разговор.</p><div class="stack">' + button('Продолжить','resume','primary',disabled) + button('Начать новую игру','new','secondary',disabled) + '</div></section>';
  } else if (ended) {
    content = '<section class="rest-card ending-card"><img class="end-lantern" src="' + import.meta.env.BASE_URL + 'images/holiday-lantern.webp" alt="Новогодний фонарик с сердцем, хвоей и снегом"><p class="eyebrow">САМОЕ ВАЖНОЕ — БЫТЬ РЯДОМ</p><h1 tabindex="-1">Спасибо за разговор</h1><p>У каждой встречи — свои истории.<br>Возвращайся, когда захочется поговорить.</p>' + button('Начать новую игру','start','primary',disabled) + '</section>';
  } else if (phase === 'depth') {
    const count = available(session!).length;
    content = '<section class="card-selection"><div class="screen-intro"><p class="eyebrow">' + escape(theme!.label) + '</p><h1 tabindex="-1">Выбери игрушку</h1><p>Любая из них — начало новой истории</p></div><div class="card-spread" aria-label="Стеклянные новогодние игрушки">' + Array.from({length:count},(_,i) => '<button class="card-back ornament-choice" data-action="draw:' + i + '" aria-label="' + ornament!.label + '. Открыть вопрос"' + (disabled ? ' disabled' : '') + '><img class="toy-image" src="' + import.meta.env.BASE_URL + 'images/' + ornament!.file + '" alt="" aria-hidden="true" draggable="false"></button>').join('') + '</div>' + button('Случайный вопрос','draw','primary random-card',disabled || !count) + '</section>';
  } else if (phase === 'theme') {
    const isTheme = true;
    const selected = session?.themeId && themeAvailable(session,session.themeId) ? session.themeId : null;
    const options = THEMES.map((t,i) => ({ key:t.id, label:t.label, color:themeAvailable(session,t.id) ? t.color : '#17634F', light:t.light, symbol:t.symbol, toy:ORNAMENTS[t.id].file, short:String(i+1), note:themeAvailable(session,t.id) ? '' : 'Все вопросы сыграны' }));
    const heading = 'О чём поговорим?';
    const restingRotation = selected ? -(options.findIndex(t => String(t.key) === String(selected)) + .5) * 360/options.length : 0;
    content = '<section class="selection"><div class="screen-intro"><p class="eyebrow">' + (isTheme ? 'СЕМЕЙНАЯ ИГРА ДЛЯ ЖИВОГО РАЗГОВОРА' : escape(theme!.label).toUpperCase()) + '</p><h1 tabindex="-1">' + heading + '</h1><p>' + (isTheme ? 'Выбери тему или доверься случаю' : 'Глубина разговора — это открытость, а не сложность') + '</p></div><div class="choice-layout"><section class="roulette-panel" aria-label="Случайный выбор"><div class="wheel-wrap"><span class="pointer"></span><div class="wheel" style="transform:rotate(' + (spinning ? 0 : restingRotation) + 'deg)">' + wheel(options) + '</div></div><div class="roulette-caption"><p class="eyebrow">МАЛЕНЬКАЯ ИНТРИГА</p><p class="roulette-title">Пусть решит<br>рулетка</p>' + button(spinning ? 'Выбираем…' : 'Крутить','spin','spin-button',disabled) + '</div></section><section class="manual-panel" aria-label="' + (isTheme ? 'Темы' : 'Глубина разговора') + '"><div class="options ' + (isTheme ? '' : 'depth-options') + '">' + options.map(t => {
      const chosen = !spinning && String(selected) === String(t.key);
      return '<button class="option ' + (chosen ? 'chosen' : '') + (!themeAvailable(session,t.key) ? ' depleted' : '') + '" data-action="pick:' + t.key + '" aria-pressed="' + chosen + '" style="--accent:' + t.color + ';--tint:' + t.light + ';--on-accent:' + (!['#F4A24D','#8ECDE6','#AFD8C8'].includes(t.color.toUpperCase()) ? '#F7FCFF' : '#152D3A') + '"' + (disabled || !themeAvailable(session,t.key) ? ' disabled' : '') + '><span class="option-symbol" aria-hidden="true"><img src="' + import.meta.env.BASE_URL + 'images/' + t.toy + '" alt="" draggable="false"></span><span><span class="option-title">' + escape(t.label) + '</span>' + (t.note ? '<span class="option-description">' + escape(t.note) + '</span>' : '') + '</span><span class="check" aria-hidden="true">' + (chosen ? '✓' : '') + '</span></button>';
    }).join('') + '</div>' + button('Продолжить','continue','primary continue',disabled || !selected)  + '</section></div><p class="gentle-note">' + (isTheme ? 'Здесь нет правильных ответов. Только твои истории.' : 'Можно выбрать другой уровень или пропустить любой вопрос.') + '</p></section>';
  } else if (phase === 'question') {
    const q = QUESTIONS.find(q => q.id === session!.currentQuestionId)!;
    content = '<section class="question-screen"><p class="eyebrow">СЛУШАЙ. ВСПОМИНАЙ. УДИВЛЯЙСЯ.</p><article class="question-card" style="--accent:' + theme!.color + ';--tint:' + theme!.light + '"><div class="card-top"><span class="theme-badge">' + escape(theme!.label) + '</span></div><span class="quote-mark" aria-hidden="true">“</span><h1 class="question-text" tabindex="-1">' + escape(q.text) + '</h1><div class="card-bottom"><span>Вопрос ' + q.displayNumber + '</span><span aria-hidden="true">✧</span></div></article><p class="gentle-note">Каждый может ответить, послушать или пропустить.<br>У разговора нет таймера.</p><div class="question-actions">' + button('Выбрать игрушку','next','primary',disabled) + button('Пропустить','skip','secondary',disabled) + '</div>' + button('Сменить тему','change','text-button',disabled) + '</section>';
  } else {
    const all = session!.shownIds.length === QUESTIONS.length;
    content = '<section class="rest-card"><div class="story-symbol"><img src="' + import.meta.env.BASE_URL + 'images/two-snowmen-logo.png" alt=""></div><h1 tabindex="-1">' + (all ? 'У каждой истории есть продолжение' : 'Попробуем другую тему?') + '</h1><p>' + (all ? 'Все вопросы этой игры уже были показаны. Можно начать новую игру или завершить разговор.' : 'Все вопросы этой темы уже показаны. Выбери другую тему или начни новую игру.') + '</p><div class="stack">' + (!all ? button('Сменить тему','change','primary',disabled) : '') + button('Начать новую игру','new',all ? 'primary' : 'secondary',disabled) + button('Завершить игру','end','text-button',disabled) + '</div></section>';
  }
  const focusKey = (document.activeElement as HTMLElement)?.dataset.action;
  app.innerHTML = '<div class="page" data-screen="' + (welcome ? 'welcome' : resume || invalid || ended ? 'rest' : phase) + '" data-offline-ready="' + ready + '"><header class="site-header"><a class="brand" href="' + import.meta.env.BASE_URL + '" aria-label="Сближение — главная"><img class="brand-mark" src="' + import.meta.env.BASE_URL + 'images/two-snowmen-logo.png" alt=""><span>Сближение</span></a>' + button('Как играть','rules','text-button') + '</header><main>' + (error ? '<div class="error" role="alert"><p>' + escape(error) + '</p>' + (pending ? button('Повторить','retry','secondary') : button('Загрузить сохранённую игру','reload','secondary')) + '</div>' : '') + content + '</main><footer>' + (!welcome && !resume && phase === 'depth' ? button('Назад к темам','back','text-button',disabled) : '') + (session && !welcome && !resume && !invalid && phase !== 'exhausted' ? button('Завершить игру','end','text-button',disabled) : '') + '<p class="offline-status" hidden>' + (ready ? '<span aria-hidden="true">✓ </span>' : '') + escape(offline) + '</p>' + (!ready && offline.startsWith('Не удалось') ? button('Повторить подготовку','offline','text-button') : '') + (update ? (session ? '<p>Обновление готово. Его можно применить после игры.</p>' : button('Обновить приложение','update','text-button')) : '') + '<p class="footer-line">Ближе друг к другу, история за историей</p></footer></div>';
  app.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach(el => el.addEventListener('click', () => void handle(el.dataset.action!)));
  app.querySelector('.brand')?.addEventListener('click', e => { e.preventDefault(); if (!resume && session) void act({type:'change'}); });
  if (focusKey) app.querySelector<HTMLElement>('[data-action="' + focusKey + '"]')?.focus({ preventScroll: true });
}
function wheel(options: {key:string; color:string; light:string; symbol:string; toy:string}[]) {
  const n = options.length;
  const defs = '<defs><radialGradient id="sector-glass" cx="30%" cy="18%" r="85%"><stop offset="0" stop-color="white" stop-opacity=".8"/><stop offset=".24" stop-color="white" stop-opacity=".24"/><stop offset=".58" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="#041E29" stop-opacity=".45"/></radialGradient><linearGradient id="gold-rim" x2=".8" y2="1"><stop stop-color="#FFF5C9"/><stop offset=".28" stop-color="#D7AD63"/><stop offset=".5" stop-color="#FFF3CA"/><stop offset="1" stop-color="#8F6835"/></linearGradient><radialGradient id="center-glass" cx="30%" cy="20%"><stop stop-color="#FFFFFF"/><stop offset=".45" stop-color="#EEF8FF"/><stop offset="1" stop-color="#81A9BB"/></radialGradient></defs>';
  const paths = options.map((option,i) => {
    const color = option.color;
    const a = (i * 2 * Math.PI/n) - Math.PI/2, b = ((i+1)*2*Math.PI/n)-Math.PI/2;
    const mid = (a+b)/2;
    const shape = 'M100 100 L' + (100+91*Math.cos(a)) + ' ' + (100+91*Math.sin(a)) + ' A91 91 0 0 1 ' + (100+91*Math.cos(b)) + ' ' + (100+91*Math.sin(b)) + 'Z';
    return '<path data-option="' + option.key + '" d="' + shape + '" fill="' + color + '" stroke="#F8E3B2" stroke-width="1.3"/><path class="sector-gloss" d="' + shape + '" fill="url(#sector-glass)" pointer-events="none"/><image href="' + import.meta.env.BASE_URL + 'images/' + option.toy + '" x="' + (100+62*Math.cos(mid)-16) + '" y="' + (100+62*Math.sin(mid)-16) + '" width="32" height="32"/>';
  }).join('');
  return '<svg viewBox="0 0 200 200" aria-hidden="true">' + defs + '<circle cx="100" cy="100" r="98" fill="url(#gold-rim)" stroke="#9B7946" stroke-width="1"/><circle cx="100" cy="100" r="93" fill="#235465"/>' + paths + '<circle cx="100" cy="100" r="26" fill="url(#gold-rim)"/><circle cx="100" cy="100" r="23" fill="url(#center-glass)"/><ellipse cx="93" cy="86" rx="13" ry="6" fill="white" opacity=".55"/><g class="wheel-center" fill="none" stroke="#244A58" stroke-width="2.5" stroke-linejoin="round"><path d="M86 86h21a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H95l-7 6v-6h-2a5 5 0 0 1-5-5V91a5 5 0 0 1 5-5Z"/><path d="M117 96v13a6 6 0 0 1-6 6h-5l-1 5-6-5"/></g></svg>';
}
async function commit(candidate: Session | undefined, after: () => void = () => {}) {
  if (busy) return false;
  busy = true; error = ''; pending = {candidate,after}; render();
  try {
    key = await commitRaw(key, candidate, release(candidate));
    session = candidate; pending = null; sync?.postMessage('changed'); after(); render();
    return true;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Не удалось сохранить ход игры';
    if (error.includes('другой вкладке')) pending = null;
    return false;
  } finally { busy = false; render(); }
}
async function act(action: Action) {
  if (busy || spinning || error) return;
  const before = session?.phase;
  const candidate = transition(session || fresh(), action);
  if (await commit(candidate)) {
    if (before !== candidate.phase) focusHeading();
  }
}
function focusHeading() { app.querySelector<HTMLElement>('h1')?.focus({ preventScroll:true }); window.scrollTo({ top:0, behavior:'instant' }); }
function showDialog(title: string, body: string, confirmLabel?: string, confirmed?: () => void) {
  const source = document.activeElement as HTMLElement;
  dialog.innerHTML = '<div class="dialog-inner"><h2 tabindex="-1">' + escape(title) + '</h2><div class="dialog-copy">' + body + '</div><div class="stack">' + (confirmLabel ? '<button class="primary" id="confirm-dialog">' + confirmLabel + '</button><button class="secondary" id="close-dialog">Остаться</button>' : '<button class="primary" id="close-dialog">' + (title === 'Как играть' ? 'Играть' : 'Понятно') + '</button>') + '</div></div>';
  dialog.querySelector('#close-dialog')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('#confirm-dialog')?.addEventListener('click', () => { dialog.close(); confirmed?.(); });
  dialog.onclose = () => source?.isConnected && source.focus();
  dialog.showModal();
  const initialFocus = title === 'Как играть' ? dialog.querySelector<HTMLElement>('h2')! : dialog.querySelector<HTMLElement>('#close-dialog')!;
  initialFocus.focus({preventScroll:true});
  dialog.scrollTop = 0;
}
async function handle(action: string) {
  if (action === 'rules') {
    showDialog('Как играть', '<p>Выбери тему или нажми «Крутить» рулетку. Нажми «Продолжить». Сменить тему можно в любой момент в процессе игры.</p><p>Выбери игрушку или нажми «Случайный вопрос». За каждой игрушкой спрятан вопрос.</p><ul><li>На вопрос могут ответить все желающие, в любом порядке.</li><li>Когда кто-то рассказывает, остальные слушают, не перебивая.</li><li>Можно рассказать историю или дать короткий ответ.</li><li>Можно пропустить или выбрать другой вопрос.</li></ul><p>Наслаждайся! Искренний ответ и молчаливое слушание сближают.</p><p>После первой успешной загрузки можно играть без интернета.</p>');
    return;
  }
  if (action === 'reload') { await load(); return; }
  if (action === 'offline') { void prepareOffline(); return; }
  if (action === 'retry' && pending) { const task = pending; await commit(task.candidate, task.after); return; }
  if (action === 'update' && !session) {
    if (registration?.waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {once:true});
      registration.waiting.postMessage({type:'ACTIVATE'});
    } else location.reload();
    return;
  }
  if (busy || spinning || error) return;
  if (action === 'enter') { trackPlay(); welcome=false; render(); focusHeading(); return; }
  if (action === 'resume') { resume = false; render(); focusHeading(); return; }
  if (action === 'new') {
    showDialog('Начать новую игру?', '<p>Текущая игра будет завершена. Все вопросы снова станут доступны.</p>', 'Начать новую', () => {
      void commit(fresh(), () => { resume=false; invalid=false; ended=false; }).then(focusHeading);
    }); return;
  }
  if (action === 'start') { await commit(fresh(), () => { ended=false; }); focusHeading(); return; }
  if (action === 'end') {
    showDialog('Завершить игру?', '<p>Можно продолжить разговор без карточек. Следующая игра начнётся с полной колоды.</p>', 'Завершить', () => {
      void commit(undefined, () => { ended=true; resume=false; }).then(() => { focusHeading(); void checkOffline(); });
    }); return;
  }
  if (action.startsWith('pick:')) {
    const value = action.slice(5);
    await act({type:'theme',value:value as ThemeId}); return;
  }
  if (action === 'spin') {
    const choices = THEMES.filter(t=>themeAvailable(session,t.id));
    if (!choices.length) return;
    const chosen = choices[randomIndex(choices.length)];
    const n = THEMES.length, index = THEMES.indexOf(chosen);
    const candidate = transition(session || fresh(), {type:'theme',value:chosen.id});
    spinning = true;
    const success = await commit(candidate, () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {spinning=false;return;}
      spinning=true;
      requestAnimationFrame(() => {
        const el=app.querySelector<HTMLElement>('.wheel');
        if (!el) {spinning=false;render();return;}
        const animation=el.animate([
          {transform:'rotate(0deg)'},
          {transform:'rotate(' + (1440-(index+.5)*360/n) + 'deg)'},
        ],{duration:1200,easing:'cubic-bezier(.2,.7,.2,1)',fill:'forwards'});
        void animation.finished.then(() => {spinning=false;render();}).catch(() => {spinning=false;render();});
      });
    });
    if (!success) {spinning=false;render();}
    return;
  }
  if (action === 'draw' || action.startsWith('draw:')) {
    if (session?.phase !== 'depth') return;
    await act({type:'draw',index:action === 'draw' ? undefined : Number(action.slice(5))}); return;
  }
  if (action === 'continue') { await act({type:'continue'}); return; }
  if (action === 'back' || action === 'change') { await act({type:'change'}); return; }
  if (action === 'next' || action === 'skip') {
    if (session?.phase !== 'question') return;
    await act({type:'layout'});
  }
}
async function load(attempt=0) {
  busy=true; error=''; pending=null;
  try {
    const raw=await readRaw();key=fingerprint(raw);
    invalid=false;resume=false;ended=false;session=undefined;
    if(raw.snapshot!==undefined || raw.release!==undefined){
      let candidate:Session;
      try {
        const saved=raw.snapshot as Session;
        const meta=raw.release as {formatVersion:number;sessionId:string;buildId:string};
        if(!saved || meta?.formatVersion!==1 || meta.sessionId!==saved.sessionId || meta.buildId!==saved.buildId)throw new Error('Несовместимое сохранение');
        candidate=migrateSession(saved,__BUILD_ID__);
        validateSession(candidate);
      } catch {invalid=true;return;}
      if(JSON.stringify(candidate)!==JSON.stringify(raw.snapshot)){
        key=await commitRaw(key,candidate,release(candidate));
      }
      session=candidate;resume=true;
    }
  } catch(e) {
    if(attempt===0 && e instanceof Error && e.message.includes('другой вкладке')){await load(1);return;}
    error=e instanceof Error?e.message:'Не удалось открыть сохранение';
  } finally {busy=false;render();}
}
async function checkOffline() {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return;
  try {
    const channel = new MessageChannel();
    const status = await new Promise<{ready:boolean;buildId:string}>((resolve,reject) => {
      const timer=setTimeout(() => {channel.port1.close();reject(new Error('Подготовка ещё не завершена'));}, 4000);
      channel.port1.onmessage=e => {clearTimeout(timer);channel.port1.close();resolve(e.data);};
      worker.postMessage({type:'STATUS'},[channel.port2]);
    });
    ready=status.ready;update=!!registration?.waiting || status.buildId !== __BUILD_ID__;
    offline=ready ? 'Можно играть без интернета' : 'Подготовка автономной игры ещё не завершена';
  } catch { ready=false;offline='Не удалось проверить автономную готовность'; }
  if (!spinning && !dialog.open) render();
}
async function prepareOffline() {
  if (offlinePreparing) return;
  if (!('serviceWorker' in navigator)) { offline='Автономность недоступна в этом браузере';render();return; }
  offlinePreparing = true;
  if (!ready) offline='Готовим игру для работы без интернета';
  if (!spinning && !dialog.open) render();
  try {
    registration=await navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js',{scope:import.meta.env.BASE_URL,type:'module'});
    registration.addEventListener('updatefound', () => {
      const worker=registration!.installing;
      worker?.addEventListener('statechange', () => { if (worker.state==='installed') setTimeout(() => void checkOffline(),100); });
    });
    if(registration.active)void registration.update().catch(()=>{});
    // ready never rejects when an initial installation fails. Observe the actual worker instead.
    if (registration.active?.state !== 'activated') {
      await new Promise<void>((resolve,reject) => {
        const worker=registration!.installing || registration!.waiting || registration!.active;
        if (!worker) {reject(new Error('Установка не завершена'));return;}
        const finish = (failed:boolean) => {
          clearTimeout(timer);worker.removeEventListener('statechange',changed);
          failed ? reject(new Error('Установка не завершена')) : resolve();
        };
        const changed=() => {
          if(worker.state==='activated')finish(false);
          else if(worker.state==='redundant')finish(true);
        };
        const timer=setTimeout(()=>finish(true),15000);
        worker.addEventListener('statechange',changed);changed();
      });
    }
    await checkOffline();
  } catch { ready=false;offline='Не удалось подготовить игру без интернета';render(); }
  finally {offlinePreparing=false;if(!spinning && !dialog.open)render();}
}
if (!history.state?.nashi) history.pushState({nashi:true},'',location.href);
window.addEventListener('popstate', e => {
  if (e.state?.nashi) return;
  if (dialog.open) {dialog.close();history.pushState({nashi:true},'',location.href);return;}
  if (!resume && session && session.phase !== 'theme') {void act({type:'back'});history.pushState({nashi:true},'',location.href);}
});
async function verifyCurrent() {
  if (busy) return;
  const expected=key;
  try {
    const raw=await readRaw();
    if(!busy && expected===key && fingerprint(raw)!==key){error='Игра изменилась в другой вкладке';pending=null;render();}
  } catch { /* An actual transition reports persistent storage failures. */ }
}
sync?.addEventListener('message', () => void verifyCurrent());
document.addEventListener('visibilitychange', () => {if(document.visibilityState==='visible'){void verifyCurrent();void prepareOffline();}});
window.addEventListener('focus', () => {
  void verifyCurrent();
  void checkOffline();
});
window.addEventListener('online', () => void prepareOffline());
navigator.serviceWorker?.addEventListener('controllerchange', () => void checkOffline());
void load().then(() => void prepareOffline());
