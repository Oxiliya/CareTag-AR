import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PW_MODULE||'playwright');
const url=process.env.CARETAG_URL||'http://localhost:5177/';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
try {
  const page=await browser.newPage({viewport:{width:589,height:900}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(new URL('/cards.html',url).href);
  const tags=await (await page.request.get(new URL('/caretags.json',url).href)).json();
  await page.waitForFunction(()=>[...document.querySelectorAll('.card img')].every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(await page.title(),'CareTag AR');
  assert.equal(await page.locator('#cardsTitle').textContent(),'CareTag AR');
  assert.equal(await page.locator('.cards-count').textContent(),tags.length+' kartu tersedia');
  assert.equal((await page.locator('.cards-back').textContent()).trim(),'Beranda');
  assert.equal((await page.locator('.cards-wordmark').textContent()).trim(),'CareTag AR');
  for(const link of ['.cards-back','.cards-wordmark']){
    assert.equal(new URL(await page.locator(link).getAttribute('href'),page.url()).pathname,'/');
  }
  assert.deepEqual(await page.locator('.card').evaluateAll(cards=>cards.map(c=>c.dataset.tagId)),tags.map(t=>t.id));
  assert.deepEqual(await page.locator('.card-item[data-card-id]').evaluateAll(items=>items.map(c=>c.dataset.cardId)),tags.map(t=>t.id));
  const choice=i=>page.locator('[data-card-choice]').nth(i);
  const selected=()=>page.locator('[data-card-choice]:checked').count();
  const printButton=page.locator('#printCards');
  const selectedCount=page.locator('#selectedCount');
  const sizes=page.locator('#cardSize');
  const countMatches=async n=>assert.equal((await selectedCount.textContent()).trim(),`${n} dari ${tags.length} kartu dipilih`);
  // User-facing names are descriptive Indonesian names; internal values stay
  // stable so the selected physical print dimensions remain unchanged.
  const sizeOptions=await sizes.locator('option').evaluateAll(options=>options.map(option=>[option.value,option.label.trim()]));
  assert.deepEqual(sizeOptions.map(([value])=>value),['compact','large']);
  assert.match(sizeOptions[0][1],/^Ukuran kecil\b/i);
  assert.match(sizeOptions[0][1],/50\s*×\s*70\s*mm/i);
  assert.match(sizeOptions[1][1],/^Ukuran standar\b/i);
  assert.match(sizeOptions[1][1],/70\s*×\s*100\s*mm/i);
  assert.ok(await sizes.evaluate(select=>select.labels?.length),'size picker must have a visible accessible label');
  assert.equal(await selected(),0);
  assert.equal(await sizes.inputValue(),'compact');
  assert.equal(await printButton.isDisabled(),true);
  await countMatches(0);
  // No browser print may be triggered with no selection.
  await page.evaluate(()=>{window.printInvocations=0;window.print=()=>{window.printInvocations++}});
  await printButton.evaluate(button=>button.click());
  assert.equal(await page.evaluate(()=>window.printInvocations),0);
  await choice(0).check();
  assert.equal(await selected(),1);
  await countMatches(1);
  assert.equal(await printButton.isDisabled(),false);
  await printButton.click();
  assert.equal(await page.evaluate(()=>window.printInvocations),1);
  await choice(2).check();
  assert.equal(await selected(),2);
  await countMatches(2);
  // Selecting all and clearing (instead of printing all automatically).
  await page.locator('#selectAllCards').click();
  assert.equal(await selected(),tags.length);
  await countMatches(tags.length);
  await page.locator('#clearCards').click();
  assert.equal(await selected(),0);
  assert.equal(await printButton.isDisabled(),true);
  await countMatches(0);
  await choice(0).check();
  await choice(2).check();

  // The printable physical dimensions do not change with screen width.
  const mm=96/25.4;
  const near=(actual,expected,why)=>assert.ok(Math.abs(actual-expected)<1,`${why}: expected ${expected}, received ${actual}`);
  async function checkPrint(ids,w,h,markerSize){
    await page.emulateMedia({media:'print'});
    const print=await page.evaluate(()=>({
      controls:[...document.querySelectorAll('.controls')].every(e=>!e.getClientRects().length),
      background:getComputedStyle(document.documentElement).backgroundColor,
      shellBorder:getComputedStyle(document.querySelector('.cards-shell')).borderLeftWidth,
      cards:[...document.querySelectorAll('.card-item[data-card-id]')].filter(e=>e.getClientRects().length).map(e=>{
        const card=e.querySelector('.card').getBoundingClientRect();
        const marker=e.querySelector('.marker').getBoundingClientRect();
        const frame=getComputedStyle(e);
        return {id:e.dataset.cardId,card:[card.width,card.height],marker:[marker.width,marker.height],frame:[frame.borderTopWidth,frame.paddingTop,frame.boxShadow]};
      })
    }));
    assert.ok(print.controls,'print must hide controls');
    assert.ok(['rgb(255, 255, 255)','rgba(0, 0, 0, 0)'].includes(print.background),'print must not consume ink on decorative page backgrounds');
    assert.equal(print.shellBorder,'0px','the new application shell must not leave a frame on print');
    assert.deepEqual(print.cards.map(c=>c.id),ids,'only selected CareTags should print');
    for(const {card,marker,frame} of print.cards){
      assert.deepEqual(frame,['0px','0px','none'],'screen-only card frame must be removed when printed');
      near(card[0],w*mm,'card width');
      near(card[1],h*mm,'card height');
      near(marker[0],markerSize*mm,'marker width');
      near(marker[1],markerSize*mm,'marker height');
    }
    await page.emulateMedia({media:'screen'});
  }
  await checkPrint([tags[0].id,tags[2].id],50,70,35);
  await choice(2).uncheck();
  await checkPrint([tags[0].id],50,70,35);
  await sizes.selectOption('large');
  assert.match(await page.locator('#sizeInfo').textContent(),/Marker 50 mm/i);
  await checkPrint([tags[0].id],70,100,50);
  await page.locator('#selectAllCards').click();
  await checkPrint(tags.map(t=>t.id),70,100,50);
  await sizes.selectOption('compact');
  assert.match(await page.locator('#sizeInfo').textContent(),/Marker 35 mm/i);
  await checkPrint(tags.map(t=>t.id),50,70,35);
  await page.locator('#clearCards').click();
  await checkPrint([],50,70,35);
  await choice(0).check();
  await choice(2).check();

  // No CSS page size should override the printer's selected paper.
  const pageSizes=await page.evaluate(()=>[...document.styleSheets].flatMap(s=>[...s.cssRules].filter(r=>r.cssText.trim().startsWith('@page')).map(r=>r.style?.getPropertyValue('size').trim())));
  assert.ok(pageSizes.every(size=>!size||size==='auto'),'print CSS must not impose a particular paper size');
  // Chromium's real PDF renderer uses the requested A5 paper size.
  await page.emulateMedia({media:'print'});
  const a5=await page.pdf({path:'../work/cards-print-a5.pdf',format:'A5',preferCSSPageSize:true,printBackground:true});
  function paperBox(pdf){
    const match=pdf.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    assert.ok(match,'No page dimensions in generated PDF');
    return match.slice(1).map(Number);
  }
  const [a5w,a5h]=paperBox(a5);
  assert.ok(Math.abs(a5w-148*72/25.4)<2&&Math.abs(a5h-210*72/25.4)<2,'A5 dimensions must be honoured');
  await page.emulateMedia({media:'screen'});
  await choice(2).uncheck();
  await page.emulateMedia({media:'print'});
  const custom=await page.pdf({path:'../work/cards-print-custom.pdf',width:'100mm',height:'150mm',preferCSSPageSize:true,printBackground:true});
  const [customW,customH]=paperBox(custom);
  assert.ok(Math.abs(customW-100*72/25.4)<2&&Math.abs(customH-150*72/25.4)<2,'custom dimensions must be honoured');
  await page.emulateMedia({media:'screen'});

  for(const size of ['large','compact']){
    await sizes.selectOption(size);
    for(const width of [320,375,589,900]){
      await page.setViewportSize({width,height:900});
      const dimensions=await page.evaluate(()=>({
        overflow:document.documentElement.scrollWidth>innerWidth,
        shortTargets:[...document.querySelectorAll('.controls button,.cards-topbar a,#cardSize,.card-choice')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<43.5).map(e=>e.id||e.className),
        clippedCards:[...document.querySelectorAll('.card-item')].filter(e=>{
          const frame=e.getBoundingClientRect(),card=e.querySelector('.card').getBoundingClientRect();
          return card.left<frame.left||card.right>frame.right;
        }).map(e=>e.dataset.cardId),
        shown:[...document.querySelectorAll('.card-item')].filter(e=>e.getClientRects().length).length
      }));
      assert.equal(dimensions.overflow,false,'horizontal overflow at '+width+' in '+size);
      assert.deepEqual(dimensions.shortTargets,[],'minimum touch targets at '+width+' in '+size);
      assert.deepEqual(dimensions.clippedCards,[],'card frame must fit the full label at '+width+' in '+size);
      assert.equal(dimensions.shown,tags.length);
    }
  }

  // The cards page is an application sibling of the guide, not an isolated
  // document. Keep their navigational frame and mint hero visually aligned.
  const guide=await browser.newPage();
  await guide.goto(new URL('/guide.html',url).href);
  await guide.locator('.guide-hero').waitFor({state:'visible'});
  const readFrame=(target,prefix,heroSelector)=>target.evaluate(({prefix,heroSelector})=>{
    const shell=document.querySelector(`.${prefix}-shell`);
    const topbar=document.querySelector(`.${prefix}-topbar`);
    const wordmark=document.querySelector(`.${prefix}-wordmark`);
    const hero=document.querySelector(heroSelector);
    const shellRect=shell.getBoundingClientRect();
    const topbarRect=topbar.getBoundingClientRect();
    const heroRect=hero.getBoundingClientRect();
    return {
      shell:[shellRect.left,shellRect.width],
      topbar:[topbarRect.left,topbarRect.width,topbarRect.height],
      horizontalHero:[heroRect.left,heroRect.width],
      heroBackground:getComputedStyle(hero).backgroundColor,
      heroBorder:getComputedStyle(hero).borderTopColor,
      heroRadius:getComputedStyle(hero).borderTopLeftRadius,
      wordmarkFont:getComputedStyle(wordmark).fontSize,
      wordmarkWeight:getComputedStyle(wordmark).fontWeight,
      wordmarkColor:getComputedStyle(wordmark.querySelector('span')).color,
    };
  },{prefix,heroSelector});
  for(const width of [320,375,589,900]){
    await page.setViewportSize({width,height:900});
    await guide.setViewportSize({width,height:900});
    await page.evaluate(()=>window.scrollTo(0,0));
    const actual=await readFrame(page,'cards','.print-intro');
    const expected=await readFrame(guide,'guide','.guide-hero');
    for(const key of ['shell','topbar','horizontalHero']){
      actual[key].forEach((value,i)=>near(value,expected[key][i],`${key} geometry at ${width}px`));
    }
    for(const key of ['heroBackground','heroBorder','heroRadius','wordmarkFont','wordmarkWeight','wordmarkColor']){
      assert.equal(actual[key],expected[key],`${key} visual consistency at ${width}px`);
    }
  }
  await guide.close();
  await page.setViewportSize({width:900,height:900});
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'../work/cards-ui-900.png'});
  await page.setViewportSize({width:589,height:900});
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'../work/cards-ui-589.png'});
  await page.setViewportSize({width:375,height:812});
  await page.locator('.card-item').last().scrollIntoViewIfNeeded();
  const buttonInView=await page.locator('#printCards').evaluate(button=>{
    const rect=button.getBoundingClientRect();
    return rect.top>=0&&rect.bottom<=innerHeight;
  });
  assert.ok(buttonInView,'print button must stay visible when selecting lower cards');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'../work/cards-ui-375.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS cards: dynamic list; guide-aligned UI and 320–900px layout; print selection (one, multiple, all, clear); Ukuran kecil/standar, 50×70/35mm and 70×100/50mm physical sizes; actual A5 and custom-paper PDF');
} finally {await browser.close()}
