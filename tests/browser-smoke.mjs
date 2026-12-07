// Run with PW_MODULE and CHROME_PATH if Playwright is not installed locally.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {openApp} from './open-app.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PW_MODULE||'playwright');
const id=process.argv[2]||'ct001',n=id==='ct001'?6:5;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+resolve('../work/'+id+'.y4m')]});
try{
 const page=await browser.newPage({viewport:{width:375,height:812},permissions:['camera']});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text().slice(0,300))});
 await openApp(page);
 const origin=new URL(page.url()).origin,traffic=[],errors=[];
 page.on('request',request=>{if(/^https?:/.test(request.url()))traffic.push({origin:new URL(request.url()).origin,method:request.method()})});
 page.on('pageerror',error=>errors.push(error.message));
 assert.equal(await page.evaluate(()=>isSecureContext),true);
 assert.equal(await page.locator('#video').evaluate(v=>v.srcObject),null);
 await page.screenshot({path:'../work/'+id+'-home.png'});
 await page.locator('#start').click();
 await page.locator('#lock').waitFor({state:'visible',timeout:25000});
 await page.waitForFunction(()=>!document.getElementById('lock').disabled);
 assert.equal(await page.locator('#tagId').textContent(),id.toUpperCase());
 assert.equal(await page.locator('#detectedCount').textContent(),n+' petunjuk');
 assert.equal(await page.locator('#resultPanel').isVisible(),false);
 assert.equal(await page.locator('#scannerPhoto').isVisible(),true);
 const buttonGap=await page.locator('#scannerPhoto').evaluate(button=>
   button.getBoundingClientRect().top-document.getElementById('lock').getBoundingClientRect().bottom);
 assert.ok(buttonGap>=8&&buttonGap<=12,'the gallery action should sit just below the lock button');
 await page.screenshot({path:'../work/'+id+'-detected.png'});
 await page.locator('#lock').click();
 await page.locator('#resultPanel').waitFor({state:'visible'});
 assert.equal(await page.locator('#scannerPhoto').isVisible(),false);
 assert.equal(await page.locator('#rescan').innerText(),'Pindai ulang');
 assert.equal(await page.locator('#count').textContent(),'1 / '+n);
 assert.equal(await page.locator('#video').evaluate(v=>v.srcObject),null);
 const snapshot=await page.locator('#frozen').evaluate(c=>c.toDataURL());
 for(let i=2;i<=n;i++){await page.locator('#next').click();assert.equal(await page.locator('#count').textContent(),i+' / '+n)}
 assert.equal(await page.locator('#next').isDisabled(),true);
 assert.equal(await page.locator('#frozen').evaluate(c=>c.toDataURL()),snapshot);
 await page.locator('#prev').click();
 assert.equal(await page.locator('#count').textContent(),(n-1)+' / '+n);
 if(id==='ct001'){
   assert.equal(await page.locator('#title').textContent(),'Setrika suhu rendah');
   const meaning=await page.locator('#meaning').textContent();
   assert.match(meaning,/Dalam standar internasional, suhu pelat setrika maksimum 120°C/);
   assert.doesNotMatch(meaning,/\bISO\b/i);
 }
 await page.waitForTimeout(400);
 assert.equal(await page.locator('#frozen').evaluate(c=>c.toDataURL()),snapshot);
 await page.screenshot({path:'../work/'+id+'-locked.png'});
 await page.locator('#rescan').click();
 assert.equal(await page.locator('#frozen').evaluate(c=>c.width),0);
 await page.locator('#lock').waitFor({state:'visible',timeout:25000});
 await page.locator('#lock').click();await page.locator('#resultPanel').waitFor({state:'visible'});
 assert.equal(await page.locator('#count').textContent(),'1 / '+n);
 await page.locator('#back').click();assert.equal(await page.locator('#home').isVisible(),true);
 assert.equal(await page.locator('#video').evaluate(v=>v.srcObject),null);
 assert.deepEqual(errors,[]);
 assert.ok(traffic.length>0&&traffic.every(r=>r.origin===origin&&r.method==='GET'),'no uploads or third-party network requests during scan, lock or rescan');
 console.log('PASS '+id+': real AR.js detection of synthetic frames; lock, carousel, snapshot unchanged, rescan, back');
}catch(e){console.log(e.message);process.exitCode=1}finally{await browser.close()}
