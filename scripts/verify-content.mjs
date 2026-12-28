import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
const manifest=JSON.parse(readFileSync('sources/MANIFEST.json','utf8'));
for(const file of manifest.files){
  const bytes=readFileSync('sources/'+file.file);
  if(createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw new Error('Изменён Excel: '+file.file);
}
const parser=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false});
const list=v=>v===undefined?[]:Array.isArray(v)?v:[v];
const text=v=>typeof v==='string'?v:v?.['#text']??'';
const themes=['Детство и воспоминания','Я и моя жизнь','Любовь и отношения','Мечты и желания','Жизнь и её смыслы','Неожиданные вопросы'];
const ids=['childhood','self','relationships','dreams','meanings','unexpected'];
function readQuestions(file,baseline=false){
  const zip=unzipSync(readFileSync('sources/'+file));
  const shared=zip['xl/sharedStrings.xml']?list(parser.parse(strFromU8(zip['xl/sharedStrings.xml'])).sst.si).map(si=>si.t?text(si.t):list(si.r).map(r=>text(r.t)).join('')):[];
  const rows=list(parser.parse(strFromU8(zip['xl/worksheets/sheet1.xml'])).worksheet.sheetData.row);
  return rows.slice(1).map((row,index)=>{
    const values=Object.fromEntries(list(row.c).map(c=>[c['@_r'].replace(/\d/g,''),c['@_t']==='s'?shared[Number(c.v)]:c['@_t']==='inlineStr'?text(c.is.t):text(c.v)]));
    const depth=values.C?Number(values.C.match(/^Уровень ([123]) /)?.[1]):null;
    const themeId=ids[themes.indexOf(values.B)];
    const category=baseline?'основной':values.D;
    if(!themeId||!values.A||!['основной','новый год'].includes(category)||depth!==null&&![1,2,3].includes(depth))throw new Error('Неизвестная карточка: '+row['@_r']);
    return {id:'q'+String(index+1).padStart(3,'0'),displayNumber:index+1,text:values.A,themeId,depth,sourceRow:Number(row['@_r']),category};
  });
}
const questions=readQuestions(manifest.primarySource);
const baseline=readQuestions(manifest.baselineSource,true);
if(JSON.stringify(questions.slice(0,60))!==JSON.stringify(baseline))throw new Error('Изменились исходные 60 вопросов');
if(questions.length!==72||questions.filter(q=>q.category==='основной').length!==60||questions.filter(q=>q.category==='новый год').length!==12||ids.some(id=>questions.filter(q=>q.themeId===id).length!==12))throw new Error('Неверный состав колоды');
const deck={deckVersion:manifest.deckVersion,questions};
if(process.argv.includes('--write'))writeFileSync('src/content/deck.json',JSON.stringify(deck,null,2)+'\n');
else if(JSON.stringify(deck)!==JSON.stringify(JSON.parse(readFileSync('src/content/deck.json','utf8'))))throw new Error('Колода не соответствует Excel');
console.log('Excel: 72 вопроса, 6×12; тематика 60 основной + 12 новый год. Первые 60 вопросов сохранены точно.');
