import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateData} from '../src/data.js';
import {renderCardsPage} from './cards-template.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const plan=read('specs/CareTag-Feature-and-Tag-Plan-v1.0.json');
const catalog=read('public/catalog/symbols.json');
const tags=plan.plannedCareTags.filter(t=>t.priority!=='expansion').sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
validateData(catalog,tags);
const symbolMap=new Map(catalog.symbols.map(s=>[s.id,s]));
mkdirSync('public/markers',{recursive:true});
const previous=[];
const rotate=m=>m.map((row,y)=>row.map((_,x)=>m[x][m.length-1-y]));
const distance=(a,b)=>a.flat().filter((v,i)=>v!==b.flat()[i]).length;
for(const tag of tags){
  const stem=tag.id.toLowerCase();
  // Deterministic 8×8 asymmetric high-contrast patterns, separated across rotations.
  let m;
  for(let attempt=0;;attempt++){
    const bytes=createHash('sha256').update(tag.id+':'+attempt).digest();
    const candidate=Array.from({length:8},(_,y)=>Array.from({length:8},(_,x)=>((bytes[y]>>x)&1)*255));
    const rotations=[candidate,rotate(candidate),rotate(rotate(candidate)),rotate(rotate(rotate(candidate)))];
    const whites=candidate.flat().filter(Boolean).length;
    if(whites>=25&&whites<=39&&rotations.slice(1).every(r=>distance(candidate,r)>=22)&&previous.every(p=>rotations.every(r=>distance(r,p)>=22))){m=candidate;break}
  }
  previous.push(m);
  const cells=m.flatMap((row,y)=>row.map((v,x)=>v?`<rect x="${8+x}" y="${8+y}" width="1" height="1" fill="white"/>`:'')).join('');
  // Black outer frame width = 1/4 of full marker. Pattern occupies exactly 50%.
  writeFileSync(`public/markers/${stem}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect width="32" height="32" fill="black"/><g transform="translate(-8 -8) scale(2)">${cells}</g></svg>\n`);
  // 16×16 samples for each B/G/R channel in each of 4 counterclockwise orientations.
  let patt='';
  for(let angle=0;angle<4;angle++){
    const expanded=Array.from({length:16},(_,y)=>Array.from({length:16},(_,x)=>m[y>>1][x>>1]));
    for(let channel=0;channel<3;channel++)patt+=expanded.map(row=>row.map(v=>String(v).padStart(3)).join(' ')).join('\n')+'\n';
    patt+='\n';m=rotate(m);
  }
  writeFileSync('public/'+tag.markerFile,patt);
}
writeFileSync('public/caretags.json',JSON.stringify(tags,null,2)+'\n');
writeFileSync('public/cards.html',renderCardsPage(tags,symbolMap));
