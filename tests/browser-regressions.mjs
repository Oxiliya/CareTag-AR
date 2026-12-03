// Regression suite: a real Chromium media-permission flow plus a canvas-camera
// fixture. Only the fixture replaces getUserMedia; production AR.js recognises
// the actual registered SVG markers drawn into the fixture stream.
// Usage: node tests/browser-regressions.mjs
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {openApp} from './open-app.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PW_MODULE||'playwright');
const url=process.env.CARETAG_URL||'http://localhost:5177/';
const origin=new URL(url).origin;
const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH,
  headless:true,
  args:['--use-fake-device-for-media-stream'],
});
const mobile={viewport:{width:320,height:700},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'};
const outcomes=[];
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:15000});
const visible=(page,id)=>page.locator('#'+id).waitFor({state:'visible',timeout:20000});
const click=(page,id)=>page.locator('#'+id).click();
const detect=(page,id)=>wait(page,id=>document.getElementById('tagId').textContent.trim()===id&&!document.getElementById('lock').disabled&&document.getElementById('lock').getClientRects().length>0,id);
const activeVideo=page=>wait(page,()=>document.getElementById('video').srcObject?.getVideoTracks().some(t=>t.readyState==='live')&&document.getElementById('video').readyState>=2);
const noVideo=page=>wait(page,()=>!document.getElementById('video').srcObject);
const patch=(page,value)=>page.evaluate(v=>Object.assign(window.camQA,v),value);
const marker=(id,x=320,y=240,size=192,angle=0)=>({id,x,y,size,angle});
const setMarkers=(page,...markers)=>patch(page,{markers});
const allEnded=page=>page.evaluate(()=>camQA.records.filter(r=>r.track).every(r=>r.track.readyState==='ended'));
const inspectTracks=page=>page.evaluate(()=>camQA.records.map(r=>({id:r.id,state:r.track?.readyState||'none'})));
async function fixture(page){
  await page.addInitScript(()=>{
    const qa=window.camQA={records:[],markers:[{id:'ct001',x:320,y:240,size:192,angle:0}],holdNext:false,denyNext:false,delay:0,width:640,height:480};
    let sequence=0,imagesPromise;
    const images=()=>imagesPromise??=Promise.all(Array.from({length:6},(_,i)=>new Promise((resolve,reject)=>{
      const id='ct00'+(i+1);
      const img=new Image();img.onload=()=>resolve([id,img]);img.onerror=reject;img.src='/markers/'+id+'.svg';
    }))).then(entries=>Object.fromEntries(entries));
    navigator.mediaDevices.getUserMedia=async constraints=>{
      const record={id:++sequence,constraints,held:false};qa.records.push(record);
      if(qa.denyNext){qa.denyNext=false;throw new DOMException('Denied by test fixture','NotAllowedError')}
      if(qa.holdNext){
        qa.holdNext=false;
        await new Promise(resolve=>{record.held=true;record.release=()=>{record.held=false;resolve()}});
      }
      if(qa.delay)await new Promise(r=>setTimeout(r,qa.delay));
      const imgs=await images();
      const canvas=document.createElement('canvas');canvas.width=qa.width;canvas.height=qa.height;
      const ctx=canvas.getContext('2d');
      const draw=()=>{
        ctx.fillStyle='#dedede';ctx.fillRect(0,0,canvas.width,canvas.height);
        for(const m of qa.markers){
          ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.angle*Math.PI/180);
          const size=m.size;
          if(imgs[m.id])ctx.drawImage(imgs[m.id],-size/2,-size/2,size,size);
          else if(m.id==='unknown'){
            ctx.fillStyle='#000';ctx.fillRect(-size/2,-size/2,size,size);
            ctx.fillStyle='#fff';ctx.fillRect(-size/4,-size/4,size/2,size/2);
          }
          ctx.restore();
        }
      };
      draw();const stream=canvas.captureStream(24);record.track=stream.getVideoTracks()[0];record.stream=stream;
      const timer=setInterval(()=>{if(record.track.readyState==='ended')clearInterval(timer);else draw()},1000/24);
      return stream;
    };
  });
}
async function layout(page){
  const measured=await page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length);
    return {horizontalOverflow:document.documentElement.scrollWidth>innerWidth,
      tiny:buttons.filter(e=>{const b=e.getBoundingClientRect();return Math.min(b.width,b.height)<43.5}).map(e=>e.id)};
  });
  assert.equal(measured.horizontalOverflow,false,'horizontal overflow');
  assert.deepEqual(measured.tiny,[],'visible buttons need 44px touch targets');
}
async function swipe(page,direction){
  const target=page.locator('#swipe');
  await target.scrollIntoViewIfNeeded();
  const r=await target.boundingBox();
  const startX=direction==='left'?r.x+r.width-24:r.x+24;
  const endX=direction==='left'?r.x+24:r.x+r.width-24;
  const y=r.y+Math.min(30,r.height/2);
  const cdp=await page.context().newCDPSession(page);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:startX,y}]});
    for(let n=1;n<=6;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:startX+(endX-startX)*n/6,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach()}
}
async function check(name,options,fn){
  if(process.env.CARETAG_TEST_FILTER&&!name.includes(process.env.CARETAG_TEST_FILTER))return;
  const context=await browser.newContext(options);
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    if(process.env.CARETAG_PREVIEW_PASSWORD)await openApp(page,url);
    await fn(page,context);
    assert.deepEqual(errors,[],'uncaught browser exceptions');
    outcomes.push({name,ok:true});console.log('PASS',name);
  }catch(error){
    outcomes.push({name,ok:false});console.error('FAIL',name,'\n',error.stack||error);
    if(errors.length)console.error('Page errors:',errors);
    try{
      console.error('UI state:',await page.locator('#status').textContent(),'tag:',await page.locator('#tagId').textContent(),'message:',await page.locator('#searchText').textContent());
      console.error('Video:',await page.locator('#video').evaluate(v=>({paused:v.paused,readyState:v.readyState,currentTime:v.currentTime,width:v.videoWidth,height:v.videoHeight,tracks:v.srcObject?.getVideoTracks().map(t=>t.readyState)})));
    }catch{}
  }finally{await context.close()}
}
try{
  await check('native Chromium deny camera, grant, retry, Back releases stream',mobile,async(page,context)=>{
    // Chromium denies every non-granted permission for this origin, without
    // monkey-patching getUserMedia or touching the physical webcam.
    await context.grantPermissions([],{origin});
    await page.goto(url);
    assert.equal(await page.evaluate(()=>isSecureContext),true);
    assert.equal(await page.evaluate(async()=> (await navigator.permissions.query({name:'camera'})).state),'denied');
    await click(page,'start');await visible(page,'retry');
    assert.match(await page.locator('#searchText').textContent(),/izin|kamera/i);
    await noVideo(page);
    await context.grantPermissions(['camera'],{origin});
    assert.equal(await page.evaluate(async()=> (await navigator.permissions.query({name:'camera'})).state),'granted');
    await click(page,'retry');await activeVideo(page);
    await page.evaluate(()=>{window.qaNativeTracks=document.getElementById('video').srcObject.getTracks()});
    await click(page,'back');await visible(page,'home');await noVideo(page);
    assert.ok(await page.evaluate(()=>qaNativeTracks.every(t=>t.readyState==='ended')));
  });

  await check('late permission completion cannot clobber newer active scanner',mobile,async page=>{
    await fixture(page);await page.goto(url);
    await patch(page,{holdNext:true});
    await click(page,'start');await wait(page,()=>camQA.records[0]?.held);
    await click(page,'back');await visible(page,'home');
    await click(page,'start');await detect(page,'CT001');
    const active=await page.evaluate(()=>document.getElementById('video').srcObject.id);
    await page.evaluate(()=>camQA.records[0].release());
    await wait(page,()=>camQA.records[0].track?.readyState==='ended');
    assert.equal(await page.evaluate(()=>document.getElementById('video').srcObject.id),active);
    assert.deepEqual(await inspectTracks(page),[{id:1,state:'ended'},{id:2,state:'live'}]);
    await click(page,'back');await noVideo(page);assert.equal(await allEnded(page),true);
  });

  await check('back during data load avoids unwanted getUserMedia; retry missing or corrupted data/assets',mobile,async page=>{
    await fixture(page);
    let releaseData,signalHeld,signalReleased;
    const blocked=new Promise(resolve=>releaseData=resolve),
      held=new Promise(resolve=>signalHeld=resolve),
      released=new Promise(resolve=>signalReleased=resolve);
    const holdRoute=async route=>{signalHeld();await blocked;await route.continue().catch(()=>{});signalReleased()};
    await page.route('**/caretags.json',holdRoute);
    await page.goto(url);await click(page,'start');await held;
    await click(page,'back');await visible(page,'home');
    releaseData();await released;await page.unroute('**/caretags.json',holdRoute);
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(()=>camQA.records.length),0,'camera should not open after canceled data load');
    // Data cache may legitimately have been filled by the interrupted request.
    await page.reload();
    const rejectData=route=>route.fulfill({status:503,contentType:'text/plain',body:'Unavailable'});
    await page.route('**/caretags.json',rejectData);
    await click(page,'start');await visible(page,'retry');
    assert.match(await page.locator('#searchText').textContent(),/aset|data|dimuat|memuat|server|gagal/i);
    assert.equal(await page.evaluate(()=>camQA.records.length),0);
    await page.unroute('**/caretags.json',rejectData);
    const missingPattern=route=>route.fulfill({status:404,body:'Missing'});
    await page.route('**/ct001.patt',missingPattern);
    await click(page,'retry');await visible(page,'retry');
    assert.match(await page.locator('#searchText').textContent(),/aset|marker|data|memuat|gagal/i);
    assert.equal(await page.evaluate(()=>camQA.records.length),0);
    await page.unroute('**/ct001.patt',missingPattern);
    const malformedPattern=route=>route.fulfill({status:200,contentType:'text/plain',body:'0 255 0 255'});
    await page.route('**/ct001.patt',malformedPattern);
    await click(page,'retry');await visible(page,'retry');
    assert.match(await page.locator('#searchText').textContent(),/pattern|marker|data|aset/i);
    assert.equal(await page.evaluate(()=>camQA.records.length),0);
    await page.unroute('**/ct001.patt',malformedPattern);
    const alteredSvg=route=>route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'});
    await page.route('**/wash-hand.svg',alteredSvg);
    await click(page,'retry');await visible(page,'retry');
    assert.match(await page.locator('#searchText').textContent(),/svg|katalog|data|aset/i);
    assert.equal(await page.evaluate(()=>camQA.records.length),0);
    await page.unroute('**/wash-hand.svg',alteredSvg);
    await click(page,'retry');await detect(page,'CT001');await click(page,'back');
    assert.equal(await allEnded(page),true);
  });

  await check('unknown + rotated/moving + multiple markers preserve a stable target',mobile,async page=>{
    await fixture(page);await page.goto(url);
    await setMarkers(page,marker('unknown'));
    await click(page,'start');await activeVideo(page);await page.waitForTimeout(650);
    assert.equal(await page.locator('#lock').isVisible(),false);
    await setMarkers(page,marker('ct002',320,240,190,20));await detect(page,'CT002');
    const before=await page.locator('#floating').evaluate(e=>parseFloat(e.style.left));
    await setMarkers(page,marker('ct002',404,240,190,45));
    await wait(page,old=>Math.abs(parseFloat(document.getElementById('floating').style.left)-old)>6,before);
    await setMarkers(page,marker('ct002',404,240,185,90));await detect(page,'CT002');
    await page.waitForTimeout(400);await detect(page,'CT002');
    await setMarkers(page,marker('ct002',440,240,192,180));
    await page.waitForTimeout(700);await detect(page,'CT002');
    await setMarkers(page,marker('ct002',440,240,145,180));
    await page.waitForTimeout(700);await detect(page,'CT002');
    await setMarkers(page,marker('ct002',440,240,192,180));
    await page.waitForTimeout(700);await detect(page,'CT002');
    await setMarkers(page,marker('ct001',154,240,192,0),marker('ct002',440,240,192,180));
    await page.waitForTimeout(700);await detect(page,'CT002');
    await setMarkers(page,marker('ct001',154,240,192,0));
    await detect(page,'CT001');await click(page,'lock');await visible(page,'resultPanel');
    assert.equal(await page.locator('#tagId').textContent(),'CT001');
    assert.equal(await allEnded(page),true);
  });

  await check('320px, reduced motion, actual touch swipe and frozen image stability',mobile,async page=>{
    await fixture(page);await page.goto(url);await layout(page);
    assert.equal(await page.locator('.hero-float').evaluate(e=>getComputedStyle(e).animationName),'none');
    await click(page,'start');await detect(page,'CT001');await layout(page);
    assert.equal(await page.locator('.symbol-panel').evaluate(e=>getComputedStyle(e).animationName),'none');
    await click(page,'lock');await visible(page,'resultPanel');await layout(page);
    assert.equal(await page.locator('#count').textContent(),'1 / 6');
    assert.equal(await allEnded(page),true);
    const frame=await page.locator('#frozen').evaluate(c=>c.toDataURL());
    assert.ok(frame.length>500);
    await swipe(page,'right');assert.equal(await page.locator('#count').textContent(),'1 / 6','left edge bound');
    await swipe(page,'left');await wait(page,()=>document.getElementById('count').textContent==='2 / 6');
    await setMarkers(page,marker('ct002',400,200,192,35));
    await swipe(page,'left');await wait(page,()=>document.getElementById('count').textContent==='3 / 6');
    await swipe(page,'right');await wait(page,()=>document.getElementById('count').textContent==='2 / 6');
    assert.equal(await page.locator('#frozen').evaluate(c=>c.toDataURL()),frame);
    await page.setViewportSize({width:480,height:320});await layout(page);
    assert.equal(await page.locator('#frozen').evaluate(c=>c.toDataURL()),frame);
    assert.equal(await page.locator('#tagId').textContent(),'CT001');
    await click(page,'rescan');await detect(page,'CT002');await click(page,'lock');await visible(page,'resultPanel');
    assert.equal(await page.locator('#count').textContent(),'1 / 5');
    assert.equal(await allEnded(page),true);
  });

  await check('paused decoded video cannot lock a stale frame; resume obtains a new frame',mobile,async page=>{
    await fixture(page);await page.goto(url);await click(page,'start');await detect(page,'CT001');
    await page.evaluate(()=>{
      document.getElementById('video').pause();
      // Invoke the lock synchronously, before UI can observe the stalled stream.
      document.getElementById('lock').click();
    });
    await visible(page,'searchPanel');
    assert.equal(await page.locator('#resultPanel').isVisible(),false,'stale frame must not produce a locked result');
    assert.match(await page.locator('#searchText').textContent(),/belum berhasil dikunci|gambar kamera berhenti|kamera/i);
    assert.equal(await page.locator('#frozen').evaluate(c=>c.width),0);
    await page.evaluate(()=>document.getElementById('video').play());
    await detect(page,'CT001');
    await click(page,'lock');await visible(page,'resultPanel');
    assert.equal(await page.locator('#count').textContent(),'1 / 6');
    assert.equal(await allEnded(page),true);
  });

  await check('portrait camera source, correct snapshot aspect and keyboard carousel',mobile,async page=>{
    await fixture(page);await page.goto(url);
    await patch(page,{width:480,height:640,markers:[marker('ct003',240,320,190,25)]});
    await click(page,'start');await detect(page,'CT003');await layout(page);
    await click(page,'lock');await visible(page,'resultPanel');
    const dimensions=await page.locator('#frozen').evaluate(c=>[c.width,c.height]);
    assert.ok(Math.abs(dimensions[0]/dimensions[1]-.75)<.01,'portrait snapshot aspect should not stretch');
    assert.equal(await page.locator('#count').textContent(),'1 / 5');
    await page.locator('#next').focus();await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#count').textContent(),'2 / 5');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#count').textContent(),'1 / 5');
    assert.equal(await allEnded(page),true);
  });

  await check('backgrounding pauses scanner and explicit resume creates a fresh stream',mobile,async page=>{
    await fixture(page);await page.goto(url);await click(page,'start');await detect(page,'CT001');
    // Chromium's headless tabs do not emulate Android background transitions.
    // Trigger the same visibility lifecycle event with a test-controlled state.
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await visible(page,'retry');await noVideo(page);assert.equal(await allEnded(page),true);
    assert.match(await page.locator('#retry').textContent(),/lanjutkan|pindai/i);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(()=>camQA.records.length),1,'no automatic reopening of the camera');
    await click(page,'retry');await detect(page,'CT001');
    assert.deepEqual(await inspectTracks(page),[{id:1,state:'ended'},{id:2,state:'live'}]);
    await click(page,'back');await noVideo(page);assert.equal(await allEnded(page),true);
  });

  await check('camera disconnect while active surfaces retry and releases stream',mobile,async page=>{
    await fixture(page);await page.goto(url);await click(page,'start');await detect(page,'CT001');
    await page.evaluate(()=>{
      const track=camQA.records.at(-1).track;
      track.stop(); // emulate native track ending due to device removal
      track.dispatchEvent(new Event('ended'));
    });
    await visible(page,'retry');await noVideo(page);
    assert.match(await page.locator('#searchText').textContent(),/kamera/i);
    await click(page,'retry');await detect(page,'CT001');
    await click(page,'back');await noVideo(page);assert.equal(await allEnded(page),true);
  });
}finally{
  await browser.close();
  const failed=outcomes.filter(o=>!o.ok);
  console.log(`REGRESSION: ${outcomes.length-failed.length}/${outcomes.length} passed, ${failed.length} failed (synthetic sources; physical camera not tested)`);
  if(failed.length)process.exitCode=1;
}
