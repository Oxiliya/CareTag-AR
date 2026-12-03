import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {openApp} from './open-app.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PW_MODULE||'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
try{
  const page=await browser.newPage({viewport:{width:320,height:700}});
  // Replace only the camera source, not AR.js, recognition, or application logic.
  await page.addInitScript(()=>{
    window.cameraFixture={id:'ct001',x:224,denied:false,tracks:[],requests:[]};
    navigator.mediaDevices.getUserMedia=async constraints=>{
      const f=window.cameraFixture;f.requests.push(constraints);
      if(f.denied)throw new DOMException('Denied','NotAllowedError');
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
      const ctx=canvas.getContext('2d'),imgs={};
      await Promise.all(Array.from({length:6},(_,i)=>new Promise((resolve,reject)=>{
        const id='ct00'+(i+1),im=new Image();imgs[id]=im;im.onload=resolve;im.onerror=reject;im.src='/markers/'+id+'.svg';
      })));
      const draw=()=>{ctx.fillStyle='#ddd';ctx.fillRect(0,0,640,480);if(imgs[f.id])ctx.drawImage(imgs[f.id],f.x,144,192,192);else if(f.id==='unknown'){ctx.fillStyle='#000';ctx.fillRect(224,144,192,192);ctx.fillStyle='#fff';ctx.fillRect(272,192,96,96)}};
      draw();const stream=canvas.captureStream(20);const track=stream.getVideoTracks()[0];f.tracks.push(track);
      const timer=setInterval(()=>{if(track.readyState==='ended')clearInterval(timer);else draw()},50);
      return stream;
    };
  });
  const set=patch=>page.evaluate(p=>Object.assign(window.cameraFixture,p),patch);
  const detect=async id=>{await set({id});await page.waitForFunction(id=>document.getElementById('tagId').textContent===id&&!document.getElementById('lock').disabled,id.toUpperCase())};
  const checkLayout=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('button:not([hidden])')].filter(b=>b.getClientRects().length).every(b=>b.getBoundingClientRect().height>=44));
  await openApp(page);assert.ok(await checkLayout());
  await set({denied:true});await page.locator('#start').click();await page.locator('#retry').waitFor({state:'visible'});
  assert.match(await page.locator('#searchText').textContent(),/Izin kamera ditolak/);assert.ok(await checkLayout());
  await page.screenshot({path:'../work/mobile-error.png'});
  await set({denied:false,id:'unknown'});await page.locator('#retry').click();
  await page.waitForFunction(()=>document.getElementById('cameraMode').textContent==='Kamera aktif');
  await page.waitForTimeout(700);assert.equal(await page.locator('#lock').isVisible(),false);
  await detect('ct001');
  const before=await page.locator('#floating').evaluate(el=>el.style.left);
  await set({x:320});await page.waitForFunction(prev=>document.getElementById('floating').style.left!==prev,before);
  await set({id:'none'});await page.locator('#lock').waitFor({state:'hidden'});
  await detect('ct001');await page.locator('#lock').click();await page.locator('#resultPanel').waitFor({state:'visible'});
  assert.equal(await page.locator('#count').textContent(),'1 / 6');
  const rect=await page.locator('#swipe').boundingBox();await page.mouse.move(rect.x+rect.width-10,rect.y+20);await page.mouse.down();await page.mouse.move(rect.x+15,rect.y+20);await page.mouse.up();
  assert.equal(await page.locator('#count').textContent(),'2 / 6');
  assert.ok(await checkLayout());
  const frozen=await page.locator('#frozen').evaluate(c=>c.toDataURL());
  await set({id:'ct002'});await page.waitForTimeout(500);
  assert.equal(await page.locator('#tagId').textContent(),'CT001');assert.equal(await page.locator('#count').textContent(),'2 / 6');
  assert.equal(await page.locator('#frozen').evaluate(c=>c.toDataURL()),frozen);
  assert.ok(await page.evaluate(()=>cameraFixture.tracks.every(t=>t.readyState==='ended')));
  await page.screenshot({path:'../work/mobile-locked-320.png'});
  await page.locator('#rescan').click();await detect('ct002');await page.locator('#lock').click();await page.locator('#resultPanel').waitFor({state:'visible'});
  assert.equal(await page.locator('#count').textContent(),'1 / 5');assert.match(await page.locator('#title').textContent(),/30°C/);
  for(const id of ['ct003','ct004','ct005','ct006']){
    await set({id});await page.locator('#rescan').click();await detect(id);await page.locator('#lock').click();await page.locator('#resultPanel').waitFor({state:'visible'});
    assert.equal(await page.locator('#tagId').textContent(),id.toUpperCase());assert.match(await page.locator('#count').textContent(),/^1 \/ [56]$/);
  }
  await page.locator('#back').click();assert.ok(await page.locator('#home').isVisible());
  assert.ok(await page.evaluate(()=>cameraFixture.requests.every(r=>r.audio===false&&r.video.facingMode.ideal==='environment')&&cameraFixture.tracks.every(t=>t.readyState==='ended')));
  console.log('PASS synthetic integration: denied/retry, unknown, movement, marker lost, swipe, frozen stability, CT001 → CT002 → CT003–CT006, stream release, 320px layout');
}finally{await browser.close()}
