import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderCardsPage} from '../scripts/cards-template.mjs';
const catalog=JSON.parse(readFileSync('public/catalog/symbols.json','utf8'));
const tags=JSON.parse(readFileSync('public/caretags.json','utf8'));
const symbols=new Map(catalog.symbols.map(s=>[s.id,s]));

test('card page title is CareTag AR and generated list reflects all active profiles',()=>{
  const page=renderCardsPage(tags,symbols);
  assert.equal(page,readFileSync('public/cards.html','utf8'));
  assert.match(page,/<title>CareTag AR<\/title>/);
  assert.match(page,/<h1 id="cardsTitle">CareTag <span>AR<\/span><\/h1>/);
  assert.match(page,new RegExp(tags.length+' kartu tersedia'));
  assert.match(page,new RegExp('0 dari '+tags.length+' kartu dipilih'));
  assert.deepEqual([...page.matchAll(/data-tag-id="([^"]+)"/g)].map(m=>m[1]),tags.map(t=>t.id));
});
test('future tag expands list and total without changing the heading',()=>{
  const future={...tags[0],id:'CT100',name:'Simulasi tambahan'};
  const page=renderCardsPage([...tags,future],symbols);
  assert.match(page,/<h1 id="cardsTitle">CareTag <span>AR<\/span><\/h1>/);
  assert.match(page,new RegExp((tags.length+1)+' kartu tersedia'));
  assert.match(page,new RegExp('0 dari '+(tags.length+1)+' kartu dipilih'));
  assert.ok(page.includes('data-tag-id="CT100"'));
  assert.ok(page.includes('/markers/ct100.svg'));
});
test('card size names are descriptive and retain the physical preset values',()=>{
  const page=renderCardsPage(tags,symbols);
  assert.match(page,/<option value="compact" selected>Ukuran kecil[^<]*50\s*×\s*70\s*mm<\/option>/i);
  assert.match(page,/<option value="large">Ukuran standar[^<]*70\s*×\s*100\s*mm<\/option>/i);
});
