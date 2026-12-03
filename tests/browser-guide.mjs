// Regression test for the standalone information menu. Browsing the guide must
// not request camera access; the real catalogue, images and filter UI are tested.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {openApp} from './open-app.mjs';
import {guideDisplayText} from '../src/guide-data.js';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PW_MODULE||'playwright');
const url=process.env.CARETAG_URL||'http://localhost:5177/';
const guideUrl=new URL('/guide.html',url).href;
const catalog=JSON.parse(await readFile(new URL('../public/catalog/symbols.json',import.meta.url),'utf8'));
const normalize=text=>String(text).normalize('NFKC').replace(/\s+/g,' ').trim();
const mobile={viewport:{width:320,height:700},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'};
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});

try{
  let cameraCalls=0;
  const context=await browser.newContext(mobile);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
  await page.exposeFunction('guideRecordedCameraRequest',()=>{cameraCalls++});
  await page.addInitScript(()=>{
    if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=async()=>{
      await window.guideRecordedCameraRequest();
      throw new DOMException('Camera must not be requested while browsing the guide','NotAllowedError');
    };
  });

  const cards=page.locator('#guideResults .guide-card[data-symbol-id]');
  const standard=id=>page.locator(`#guideStandards [data-standard="${id}"]`);
  const category=id=>page.locator(`#guideCategories [data-category="${id}"]`);
  const search=page.locator('#guideSearch');
  const currentIds=()=>cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.symbolId));
  const expected=(status,group='all')=>catalog.symbols.filter(symbol=>symbol.status===status&&(group==='all'||symbol.category===group));

  async function checkCount(n){
    await page.waitForFunction(n=>document.querySelectorAll('#guideResults .guide-card[data-symbol-id]').length===n,n);
    assert.equal(await cards.count(),n);
    const count=await page.locator('#guideCount').textContent();
    assert.match(count,new RegExp(`\\b${n}\\b`),`Result count should communicate ${n}`);
  }

  async function verifyAll(status,group='all'){
    const symbols=expected(status,group);
    await checkCount(symbols.length);
    const actual=await cards.evaluateAll(nodes=>nodes.map(node=>({
      id:node.dataset.symbolId,
      standard:node.dataset.standard,
      text:node.innerText,
      src:node.querySelector('img')?.getAttribute('src'),
    })));
    assert.equal(new Set(actual.map(data=>data.id)).size,actual.length,'No duplicate guide cards');
    assert.deepEqual(actual.map(data=>data.id).sort(),symbols.map(data=>data.id).sort(),'Expected exact catalogue subset');
    for(const item of actual){
      const symbol=symbols.find(s=>s.id===item.id);
      assert.equal(item.standard,status,`Standard for ${item.id}`);
      assert.ok(normalize(item.text).includes(normalize(guideDisplayText(symbol.title))),`Missing title: ${item.id}`);
      assert.ok(normalize(item.text).includes(normalize(guideDisplayText(symbol.meaning))),`Missing meaning: ${item.id}`);
      if(symbol.note)assert.ok(normalize(item.text).includes(normalize(guideDisplayText(symbol.note))),`Missing note: ${item.id}`);
      assert.doesNotMatch(item.text,/\b(?:ISO|ASTM)\b/i,`Technical acronym in guide card: ${item.id}`);
      assert.equal(new URL(item.src,guideUrl).pathname,`/catalog/${symbol.svgPath}`,`Wrong SVG: ${item.id}`);
    }
    // Scroll every lazy-loaded card into view, then ensure every catalogue icon
    // really decoded, rather than only having the expected src attribute.
    for(const item of actual){
      const image=page.locator(`#guideResults [data-symbol-id="${item.id}"] img`);
      await image.scrollIntoViewIfNeeded();
      await page.waitForFunction(id=>{
        const img=document.querySelector(`#guideResults [data-symbol-id="${id}"] img`);
        return img?.complete&&img.naturalWidth>0;
      },item.id,{timeout:10000});
    }
    assert.equal(await standard(status).getAttribute('aria-pressed'),'true');
    assert.equal(await category(group).getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#guideStandards [aria-pressed="true"]').count(),1);
    assert.equal(await page.locator('#guideCategories [aria-pressed="true"]').count(),1);
  }

  async function layout(width){
    await page.setViewportSize({width,height:700});
    const info=await page.evaluate(()=>({
      width:innerWidth,
      scrollWidth:document.documentElement.scrollWidth,
      shortButtons:[...document.querySelectorAll('button')].filter(button=>button.getClientRects().length&&button.getBoundingClientRect().height<43.5).map(button=>button.textContent.trim()),
    }));
    assert.ok(info.scrollWidth<=info.width+1,`Horizontal overflow at ${width}px: ${info.scrollWidth}`);
    assert.deepEqual(info.shortButtons,[],`Buttons below 44px tap height at ${width}px`);
  }

  await openApp(page,url);
  assert.ok(await page.locator('#guideLink').isVisible(),'Home must expose the guide');
  assert.ok(await page.locator('#start').isVisible(),'Home keeps scan available');
  await page.locator('#guideLink').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(guideUrl);
  await page.locator('#guideSearch').waitFor({state:'visible'});
  assert.ok(await search.evaluate(input=>input.labels?.length||input.hasAttribute('aria-label')||input.hasAttribute('aria-labelledby')),'Search must have an accessible name');

  await verifyAll('core');
  assert.equal(await cards.count(),28);
  assert.match(await standard('core').textContent(),/Simbol utama/i);
  assert.match(await standard('supplemental').textContent(),/Simbol tambahan/i);
  assert.doesNotMatch(await page.locator('#guideStandards').textContent(),/ISO|ASTM/i);
  assert.match(await page.locator('#guideCount').textContent(),/simbol utama/i);
  assert.match(await page.locator('#guideStandardNote').textContent(),/ISO/i);

  await category('ironing').focus();
  await page.keyboard.press('Space');
  await verifyAll('core','ironing');
  assert.equal(await cards.count(),4);
  await search.fill('RENDAH');
  await checkCount(1);
  assert.deepEqual(await currentIds(),['iron-low'],'Search and category should combine');
  await page.locator('#guideClear').click();
  await checkCount(4);
  await category('all').click();
  await checkCount(28);
  await search.fill('pengepresan');
  await checkCount(1);
  assert.deepEqual(await currentIds(),['iron-do-not'],'Search should cover the meaning, not only the title');
  await search.fill('penyetrikaan');
  await checkCount(4);
  assert.deepEqual((await currentIds()).sort(),expected('core','ironing').map(s=>s.id).sort(),'Search should cover category names');
  await search.fill('  PEMUTIH NONKLORIN  ');
  await page.waitForFunction(()=>[...document.querySelectorAll('#guideResults .guide-card')].some(card=>card.dataset.symbolId==='bleach-non-chlorine'));
  assert.ok((await currentIds()).includes('bleach-non-chlorine'),'Search should be case-insensitive and trimmed');
  assert.ok(!(await currentIds()).includes('iron-medium'),'Search should omit unrelated records');
  await search.fill('qzxw-tidak-ada-2026');
  await checkCount(0);
  assert.ok(await page.locator('#guideEmpty').isVisible(),'Empty result needs an explanation');
  await page.locator('#guideReset').click();
  await checkCount(28);
  assert.equal(await search.inputValue(),'');

  await standard('supplemental').focus();
  await page.keyboard.press('Enter');
  await verifyAll('supplemental');
  assert.equal(await cards.count(),13);
  assert.match(await page.locator('#guideCount').textContent(),/simbol tambahan/i);
  const supplementalNote=await page.locator('#guideStandardNote').textContent();
  assert.match(supplementalNote,/ASTM/i);
  assert.match(supplementalNote,/Amerika Utara/i,'The regional standard must be clearly distinguished');
  await category('drying').click();
  await verifyAll('supplemental','drying');
  assert.equal(await cards.count(),8);
  await category('all').click();
  await standard('core').click();
  await checkCount(28);

  for(const width of [320,375,480]) await layout(width);
  await page.locator('#guideBack').focus();
  await page.keyboard.press('Enter');
  await page.locator('#start').waitFor({state:'visible'});
  assert.equal(new URL(page.url()).pathname,'/');
  assert.equal(cameraCalls,0,'Guide navigation must never call getUserMedia');
  assert.deepEqual(errors,[],'No browser errors during successful guide browsing');
  await context.close();
  console.log('PASS guide: home navigation, all 41 catalogue titles/meanings/SVGs, ISO/ASTM separation, keyboard, category+search+empty/reset, 320/375/480px, no camera or console errors');

  // A separate context deliberately makes the catalogue fail once. Retrying
  // must load the real data back in, without requiring camera permissions.
  const recovery=await browser.newContext(mobile);
  const fail=await recovery.newPage();
  let failures=0;
  await fail.route('**/catalog/symbols.json',async route=>{
    failures++;
    if(failures===1) await route.fulfill({status:503,contentType:'application/json',body:'{}'});
    else await route.continue();
  });
  await fail.goto(guideUrl);
  await fail.locator('#guideError').waitFor({state:'visible',timeout:20000});
  assert.ok(await fail.locator('#guideRetry').isVisible());
  await fail.locator('#guideRetry').click();
  await fail.waitForFunction(()=>document.querySelectorAll('#guideResults .guide-card[data-symbol-id]').length===28);
  assert.equal(await fail.locator('#guideError').isVisible(),false);
  assert.ok(failures>=2);
  await recovery.close();
  console.log('PASS guide recovery: fetch failure gives retry, successful retry restores all 28 ISO entries');
}finally{await browser.close()}
