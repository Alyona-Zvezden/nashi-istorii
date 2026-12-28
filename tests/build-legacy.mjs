// Reproduce the actually deployed 60-question client/worker for migration tests.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'vite';
const root=resolve('test-results/legacy-project');
mkdirSync(root,{recursive:true});cpSync('src',root+'/src',{recursive:true});
for(const [fixture,target] of [['main.ts.txt','src/main.ts'],['game.ts.txt','src/domain/game.ts'],['sw.js.txt','src/offline/sw.js'],['deck.json','src/content/deck.json'],['index.html','index.html']]){
  writeFileSync(root+'/'+target,readFileSync('tests/fixtures/legacy/'+fixture));
}
await build({configFile:resolve('vite.config.mjs'),root,publicDir:resolve('public'),build:{outDir:resolve(process.env.OUT_DIR),emptyOutDir:true,rollupOptions:{input:{app:root+'/index.html',worker:root+'/src/offline/sw.js'}}}});
