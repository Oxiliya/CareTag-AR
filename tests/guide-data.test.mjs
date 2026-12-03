import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateGuideCatalog,filterGuideSymbols,loadGuideData,guideDisplayText} from '../src/guide-data.js';

const catalog=JSON.parse(readFileSync('public/catalog/symbols.json','utf8'));
const {symbols,categories}=validateGuideCatalog(catalog);
const search=options=>filterGuideSymbols(symbols,categories,options);

test('guide uses all original verified symbols and keeps ISO and ASTM separate',()=>{
  assert.equal(symbols.length,41);
  const iso=search({standard:'core'}),astm=search({standard:'supplemental'});
  assert.equal(iso.length,28);assert.ok(iso.every(s=>s.standard==='ISO 3758:2023'));
  assert.equal(astm.length,13);assert.ok(astm.every(s=>s.standard==='ASTM / panduan Amerika Utara'));
  const isoIds=new Set(iso.map(s=>s.id));assert.ok(astm.every(s=>!isoIds.has(s.id)));
  for(const s of symbols)assert.equal(createHash('sha256').update(readFileSync('public/catalog/'+s.svgPath)).digest('hex'),s.sha256);
});
test('filters combine category, search, and standard without mixing standards',()=>{
  assert.equal(search({standard:'core',category:'washing'}).length,12);
  assert.equal(search({standard:'supplemental',category:'washing'}).length,4);
  assert.equal(search({standard:'supplemental',category:'ironing'}).length,0);
  assert.deepEqual(search({standard:'core',category:'ironing',query:'setrika suhu rendah'}).map(s=>s.id),['iron-low']);
  assert.ok(search({standard:'core',query:'40 ° C'}).some(s=>s.id==='wash-normal-40'));
  assert.equal(search({standard:'core',category:'bleaching',query:'siklus cuci'}).length,0);
  assert.equal(search({standard:'core',query:'xkzq-invalid'}).length,0);
});
test('search is insensitive to case, whitespace, and degree formatting',()=>{
  const ids=q=>search({standard:'core',query:q}).map(s=>s.id);
  assert.deepEqual(ids('40°C'),ids(' 40 ° C '));
  assert.deepEqual(ids('PENGERING PUTAR'),ids('pengering putar'));
  assert.ok(ids('non klorin').includes('bleach-non-chlorine'));
});
test('guide wording expands technical acronyms without changing temperature or the catalogue',()=>{
  for(const s of symbols)for(const value of [s.title,s.meaning,s.note,s.temperatureType]){
    if(!value)continue;
    const text=guideDisplayText(value);
    assert.doesNotMatch(text,/\b(?:ISO|ASTM)\b/i);
    assert.doesNotMatch(text,/edisi 2023/i);
    assert.deepEqual(text.match(/\d+°C/g)||[],value.match(/\d+°C/g)||[]);
  }
  const dryer=symbols.find(s=>s.id==='dry-tumble-low');
  assert.match(dryer.meaning,/ISO 3758:2023/);
  assert.match(guideDisplayText(dryer.meaning),/standar internasional,/);
  assert.match(guideDisplayText(dryer.note),/standar Amerika Utara/);
  assert.ok(search({standard:'core',query:'standar internasional'}).some(s=>s.id==='dry-tumble-low'));
  assert.ok(search({standard:'supplemental',query:'standar Amerika Utara'}).some(s=>s.id==='dry-tumble-any-heat'));
});
test('guide rejects invalid catalog before displaying meanings',()=>{
  for(const bad of [
    {...catalog,symbols:[...catalog.symbols,catalog.symbols[0]]},
    {...catalog,symbols:catalog.symbols.map((s,i)=>i?s:{...s,meaning:''})},
    {...catalog,symbols:catalog.symbols.map((s,i)=>i?s:{...s,temperatureC:'unknown'})},
    {...catalog,symbols:catalog.symbols.map((s,i)=>i?s:{...s,svgPath:'../broken.svg'})}
  ])assert.throws(()=>validateGuideCatalog(bad));
});
test('guide can load independently from CareTag profiles and rejects HTTP failure',async()=>{
  const old=globalThis.fetch,calls=[];
  try{
    globalThis.fetch=async url=>{calls.push(url);return new Response(JSON.stringify(catalog),{headers:{'content-type':'application/json'}})};
    assert.equal((await loadGuideData()).symbols.length,41);
    assert.deepEqual(calls,['/catalog/symbols.json']);
    globalThis.fetch=async()=>new Response('Unavailable',{status:503});
    await assert.rejects(loadGuideData(),/tidak dapat dimuat/);
  }finally{globalThis.fetch=old}
});
