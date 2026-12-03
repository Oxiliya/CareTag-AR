import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateData,validatePattern,loadData} from '../src/data.js';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
const catalog=read('public/catalog/symbols.json'),tags=read('public/caretags.json');
const patt=t=>readFileSync('public/'+t.markerFile,'utf8');
test('validate malformed catalog schema, paths, identity and standard',()=>{
  const invalid=[
    {...catalog,groups:null},
    {...catalog,groups:[...catalog.groups,catalog.groups[0]]},
    {...catalog,symbols:[null]},
    {...catalog,symbols:catalog.symbols.map((s,i)=>i?s:{...s,svgPath:'../wrong.svg'})},
    {...catalog,symbols:catalog.symbols.map((s,i)=>i?s:{...s,standard:'wrong'})}
  ];
  for(const c of invalid)assert.throws(()=>validateData(c,tags));
  for(const t of [[null],[{...tags[0],markerFile:'../ct001.patt'}],[{...tags[0],symbolIds:'wash-hand'}],[{...tags[0],name:''}]])assert.throws(()=>validateData(catalog,t));
});

test('generated marker rotations are valid and marker IDs are unique even after rotation',()=>{
  const keys=new Set(tags.map(t=>validatePattern(patt(t))));
  assert.equal(keys.size,tags.length);
  const words=patt(tags[0]).trim().split(/\s+/);
  assert.equal(validatePattern([...words.slice(768),...words.slice(0,768)].join(' ')),validatePattern(patt(tags[0])));
  const corrupt=words.slice();corrupt[256]=corrupt[256]==='0'?'255':'0';
  assert.throws(()=>validatePattern(corrupt.join(' ')),/Rotasi\/channel/);
  assert.throws(()=>validatePattern('0 255'),/Format/);
});

test('actual marker SVG grid exactly matches the initial .patt pixel matrix',()=>{
  for(const t of tags){
    const stem=t.id.toLowerCase();
    const svg=readFileSync('public/markers/'+stem+'.svg','utf8');
    const xy=[...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" fill="white"\/>/g)].map(m=>[Number(m[1])-8,Number(m[2])-8]);
    const pixels=patt(t).trim().split(/\s+/).slice(0,256).map(Number);
    for(let y=0;y<16;y++)for(let x=0;x<16;x++)assert.equal(pixels[y*16+x],xy.some(([cx,cy])=>cx===(x>>1)&&cy===(y>>1))?255:0,`${t.id}, x:${x}, y:${y}`);
  }
});

test('runtime loader rejects damaged SVG, invalid pattern and duplicate marker contents',async()=>{
  const original=globalThis.fetch;
  const firstSvg='/catalog/'+catalog.symbols.find(s=>s.id===tags[0].symbolIds[0]).svgPath;
  const firstPattern='/'+tags[0].markerFile,secondPattern='/'+tags[1].markerFile;
  const fixture=overrides=>async url=>{
    if(Object.hasOwn(overrides,url))return new Response(overrides[url],{status:200,headers:{'content-type':'text/plain'}});
    return new Response(readFileSync('public'+url));
  };
  try{
    globalThis.fetch=fixture({});
    assert.equal((await loadData()).tags.length,tags.length);
    globalThis.fetch=fixture({[firstSvg]:'<svg xmlns="http://www.w3.org/2000/svg"></svg>'});
    await assert.rejects(loadData(),/SVG berbeda/);
    globalThis.fetch=fixture({[firstPattern]:'invalid'});
    await assert.rejects(loadData(),/Format pattern/);
    globalThis.fetch=fixture({[secondPattern]:patt(tags[0])});
    await assert.rejects(loadData(),/marker duplikat/);
  }finally{globalThis.fetch=original}
});
