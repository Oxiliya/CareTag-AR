import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Session,StableTarget,coverAnchor,frameAnchor} from '../src/session.js';
import {validateData} from '../src/data.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const catalog=read('public/catalog/symbols.json'),tags=read('public/caretags.json');
const [ct1,ct2]=tags;
const target=(tag,stable=true)=>({tag,stable,anchor:{x:.4,y:.6}});
test('TC-10: 41 katalog, enam tag, SVG asli dan marker unik',()=>{
  const data=validateData(catalog,tags);
  assert.equal(data.symbols.size,41);assert.equal(tags.length,6);
  assert.deepEqual(ct1.symbolIds,['wash-hand','bleach-do-not','dry-tumble-do-not','dry-flat','iron-low','professional-dryclean-do-not']);
  assert.equal(ct2.symbolIds.length,5);
  for(const s of data.symbols.values())assert.equal(createHash('sha256').update(readFileSync('public/catalog/'+s.svgPath)).digest('hex'),s.sha256);
  const patterns=new Set();
  for(const t of tags){
    const pattern=readFileSync('public/'+t.markerFile,'utf8').trim().split(/\s+/).map(Number);
    assert.equal(pattern.length,3072);assert.ok(pattern.every(n=>n===0||n===255));
    assert.ok(existsSync('public/markers/'+t.id.toLowerCase()+'.svg'));
    assert.ok(!patterns.has(pattern.join(',')));patterns.add(pattern.join(','));
  }
});
test('TC-10: duplikat marker, simbol tidak ada atau beda standar ditolak',()=>{
  for(const modified of [[ct1,{...ct2,markerFile:ct1.markerFile}],[{...ct1,symbolIds:['missing']}],[{...ct1,standard:'ASTM'}]])assert.throws(()=>validateData(catalog,modified));
});
test('TC-02/07/12: target stabil, tidak bercampur, hilang menonaktifkan lock',()=>{
  const stable=new StableTarget(300),s=new Session();s.start();
  s.detect(stable.update([target(ct1)],0));assert.equal(s.beginLock(),false);
  s.detect(stable.update([target(ct2),target(ct1)],310));assert.equal(s.candidate.tag.id,'CT001');assert.equal(s.state,'DETECTED');
  s.detect(stable.update([],320));assert.equal(s.state,'SEARCHING');assert.equal(s.beginLock(),false);
});
test('TC-03/04/05/06: locked immutable, batas carousel dan rescan',()=>{
  const s=new Session();s.start();s.detect(target(ct1));assert.ok(s.beginLock());
  const frame={width:640,height:480};assert.ok(s.finishLock(target(ct1),frame));assert.equal(s.index,0);
  s.move(-1);assert.equal(s.index,0);
  for(let i=0;i<9;i++)s.move(1);
  assert.equal(s.index,5);s.detect(target(ct2));assert.equal(s.locked.tag.id,'CT001');assert.equal(s.locked.frame,frame);
  s.start();assert.equal(s.locked,null);assert.equal(s.index,0);s.detect(target(ct2));s.beginLock();s.finishLock(target(ct2),frame);
  assert.equal(s.locked.tag.id,'CT002');assert.equal(s.index,0);assert.equal(s.locked.tag.symbolIds.length,5);
  s.home();assert.equal(s.locked,null);assert.equal(s.state,'HOME');
});
test('TC-07: frame invalid dan kandidat salah tidak dikunci',()=>{
  for(const [item,frame] of [[null,{}],[target(ct2),{}],[target(ct1),null],[target(ct1,false),{}]]){
    const s=new Session();s.start();s.detect(target(ct1));s.beginLock();assert.equal(s.finishLock(item,frame),false);assert.equal(s.state,'SEARCHING');
  }
});
test('Anchor konsisten untuk crop dan ukuran frame sama',()=>{
  assert.deepEqual(coverAnchor({x:.5,y:.5},640,480,320,240),{x:.5,y:.5});
  assert.deepEqual(coverAnchor({x:.25,y:.5},640,480,480,480),{x:1/6,y:.5});
});
test('Foto potret ditampilkan utuh dan posisi marker mengikuti ruang di sisi foto',()=>{
  assert.deepEqual(frameAnchor({x:0,y:.25},300,600,400,300,'contain'),{x:.3125,y:.25});
});
test('Hasil foto yang dibatalkan tidak dapat menggantikan sesi kamera berikutnya',()=>{
  const s=new Session();
  const frame={width:360,height:640};
  s.start('photo');
  s.home();
  s.start();
  s.finishPhoto(target(ct1),frame);
  assert.equal(s.state,'SEARCHING');
  assert.equal(s.locked,null);
  s.start('photo');
  s.finishPhoto(target(ct2),frame);
  assert.equal(s.state,'LOCKED');
  assert.equal(s.locked.tag,ct2);
  assert.equal(s.index,0);
});
