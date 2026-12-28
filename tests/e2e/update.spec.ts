import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';

test('следующий вход автоматически обновляет прежнюю колоду из 60 вопросов, сохраняя игру',async({browser})=>{
  test.setTimeout(120000);
  const paths:Record<string,string>={};
  for(const id of ['release-a','release-b']) {
    const env={...process.env,APP_BUILD_ID:id,OUT_DIR:'test-results/'+id};
    execFileSync(process.execPath,id==='release-a'?['tests/build-legacy.mjs']:['node_modules/vite/bin/vite.js','build'],{env,stdio:'pipe'});
    execFileSync(process.execPath,['scripts/build-offline.mjs'],{env,stdio:'pipe'});
    paths[id]=resolve('test-results',id);
  }
  let active='release-a';
  let incomplete = false;
  const base='/nashi-istorii/';
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url!,'http://127.0.0.1');
    if(!url.pathname.startsWith(base)){res.writeHead(404).end();return;}
    const relative=decodeURIComponent(url.pathname.slice(base.length))||'index.html';
    if(incomplete && relative==='icons/winter-icon-512.png'){res.writeHead(503).end();return;}
    const file=resolve(paths[active],relative);
    if(!file.startsWith(paths[active]+'/') && !file.startsWith(paths[active]+'\\')){res.writeHead(403).end();return;}
    try {
      const data=await readFile(file);
      const type=({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp'} as Record<string,string>)[extname(file)]||'application/octet-stream';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(data);
    }catch{res.writeHead(404).end();}
  });
  await new Promise<void>(resolve=>server.listen(48972,'0.0.0.0',resolve));
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  try {
    const page=await context.newPage();await page.goto('http://127.0.0.1:48972'+base);await page.getByRole('button',{name:'Играть',exact:true}).click();
    await expect(page.locator('.page[data-offline-ready="true"]')).toBeVisible();
    await page.locator('[data-action="pick:childhood"]').click();
    await page.getByRole('button',{name:'Продолжить',exact:true}).click();
    await page.getByRole('button',{name:'Случайный вопрос',exact:true}).click();
    const question=await page.locator('.question-text').textContent();
    const before=await page.evaluate(()=>new Promise<any>(resolve=>{const r=indexedDB.open('nashi-istorii:nashi-istorii');r.onsuccess=()=>{const db=r.result,tx=db.transaction('session');const get=tx.objectStore('session').get('active');tx.oncomplete=()=>{db.close();resolve(get.result)};};}));
    expect(before.deckVersion).toBe('base-60-v1');
    expect(await page.locator('meta[name="app-release"]').getAttribute('content')).toBe('release-a');
    active='release-b';
    incomplete=true;
    const failed=await page.evaluate(async()=> {
      const r=(await navigator.serviceWorker.getRegistration())!;
      return new Promise<string>((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Не получен результат установки')),7000);
        r.addEventListener('updatefound',()=>{
          const worker=r.installing!;
          worker.addEventListener('statechange',()=>{if(worker.state==='redundant'){clearTimeout(timeout);resolve('failed');}});
        },{once:true});
        void r.update().catch(()=>{clearTimeout(timeout);resolve('failed');});
      });
    });
    expect(failed).toBe('failed');
    await page.reload();await page.getByRole('button',{name:'Играть',exact:true}).click();await page.getByRole('button',{name:'Продолжить',exact:true}).click();
    await expect(page.locator('.question-text')).toHaveText(question!);
    await expect(page.locator('meta[name="app-release"]')).toHaveAttribute('content','release-a');
    incomplete=false;
    await page.close();
    // A real legacy client registers the new worker on this next entry.
    const updated=await context.newPage();await updated.goto('http://127.0.0.1:48972'+base);
    await expect(updated.locator('meta[name="app-release"]')).toHaveAttribute('content','release-b',{timeout:15000});
    await updated.getByRole('button',{name:'Играть',exact:true}).click();
    await expect(updated.getByRole('heading',{name:'Продолжим разговор?'})).toBeVisible();
    await updated.getByRole('button',{name:'Продолжить',exact:true}).click();
    await expect(updated.locator('.question-text')).toHaveText(question!);
    const migrated=await updated.evaluate(()=>new Promise<any>(resolve=>{const r=indexedDB.open('nashi-istorii:nashi-istorii');r.onsuccess=()=>{const db=r.result,tx=db.transaction('session');const get=tx.objectStore('session').get('active');tx.oncomplete=()=>{db.close();resolve(get.result)};};}));
    expect(migrated.buildId).toBe('release-b');expect(migrated.deckVersion).toBe('base-72-v2');
    expect(migrated.shownIds).toEqual(before.shownIds);expect(migrated.currentQuestionId).toBe(before.currentQuestionId);
    await expect(updated.locator('.page[data-offline-ready="true"]')).toBeVisible();
    await updated.close();await context.setOffline(true);
    const cold=await context.newPage();await cold.goto('http://127.0.0.1:48972'+base);
    await expect(cold.locator('meta[name="app-release"]')).toHaveAttribute('content','release-b');
    await cold.getByRole('button',{name:'Играть',exact:true}).click();
    await cold.getByRole('button',{name:'Продолжить',exact:true}).click();
    await expect(cold.locator('.question-text')).toHaveText(question!);
    await cold.getByRole('button',{name:'Выбрать игрушку',exact:true}).click();
    await expect(cold.locator('.ornament-choice')).toHaveCount(11);
  }finally{await context.close();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
