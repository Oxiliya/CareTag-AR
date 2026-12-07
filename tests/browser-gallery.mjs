import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {openApp} from './open-app.mjs';
import {guideDisplayText} from '../src/guide-data.js';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const cards = JSON.parse(await readFile(new URL('../public/caretags.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('../public/catalog/symbols.json', import.meta.url), 'utf8'));

// Use the artwork printed on the cards, with filenames unrelated to the marker ID.
async function photo(page, ids, mimeType = 'image/png', portrait = false) {
  const encoded = await page.evaluate(async ({ids, mimeType, portrait}) => {
    const canvas = document.createElement('canvas');
    canvas.width = portrait ? 600 : 800;
    canvas.height = portrait ? 800 : 600;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const size = 180;
    for (const [index, id] of ids.entries()) {
      const image = new Image();
      image.src = `/markers/${id.toLowerCase()}.svg`;
      await image.decode();
      const centerX = canvas.width * (index + 1) / (ids.length + 1);
      context.save();
      context.translate(centerX, canvas.height / 2);
      context.rotate(Math.PI / 12);
      context.drawImage(image, -size / 2, -size / 2, size, size);
      context.restore();
    }
    return canvas.toDataURL(mimeType, 0.87).split(',')[1];
  }, {ids, mimeType, portrait});
  const name = mimeType === 'image/png' ? 'tangkapan-layar.png' : 'foto.jpg';
  return {name, mimeType, buffer: Buffer.from(encoded, 'base64')};
}

async function openPicker(page, button) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator(button).click(),
  ]);
  assert.equal(await chooser.element().getAttribute('id'), 'photoInput');
  assert.equal(chooser.isMultiple(), false);
  return chooser;
}

async function choose(page, button, file) {
  await (await openPicker(page, button)).setFiles(file);
}

// Wait for the test camera's denial before using the gallery, so a late
// permission response can't mask an unintended second camera request.
async function enterScanner(page, button) {
  const requests = await page.evaluate(() => window.cameraRequests);
  await page.locator(button).click();
  await page.locator('#retry').waitFor({state: 'visible'});
  assert.match(await page.locator('#searchText').innerText(), /izin kamera ditolak/i);
  assert.equal(await page.locator('#scannerPhoto').isVisible(), true);
  assert.equal(await page.evaluate(() => window.cameraRequests), requests + 1);
}

async function expectCard(page, card) {
  await page.locator('#resultPanel').waitFor({state: 'visible'});
  assert.equal(await page.locator('#rescan').innerText(), 'Pindai ulang');
  assert.equal(await page.getByRole('button', {name: /galeri|pilih foto/i}).count(), 0);
  assert.equal(await page.locator('#tagId').innerText(), card.id);
  assert.equal(await page.locator('#count').innerText(), `1 / ${card.symbolIds.length}`);
  const first = catalog.symbols.find(symbol => symbol.id === card.symbolIds[0]);
  assert.equal(await page.locator('#title').textContent(), guideDisplayText(first.title));
  assert.equal(await page.locator('#meaning').textContent(), guideDisplayText(first.meaning));
  assert.equal(await page.locator('#video').evaluate(video => video.srcObject), null);
}

const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, headless: true});
try {
  const page = await browser.newPage({viewport: {width: 375, height: 812}, isMobile: true, hasTouch: true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  await page.addInitScript(() => {
    window.cameraRequests = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraRequests++;
      throw new DOMException('Camera unavailable in gallery test', 'NotAllowedError');
    };
  });
  await openApp(page);
  const origin = new URL(page.url()).origin;
  const unexpectedRequests = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && (url.origin !== origin || request.method() !== 'GET')) {
      unexpectedRequests.push([request.method(), url.origin]);
    }
  });

  assert.equal(await page.getByRole('button', {name: /galeri|pilih foto/i}).count(), 0);
  assert.equal(await page.evaluate(() => window.cameraRequests), 0);
  for (const [index, card] of cards.entries()) {
    const portrait = index % 2 === 0;
    const file = await photo(page, [card.id], portrait ? 'image/jpeg' : 'image/png', portrait);
    await enterScanner(page, index === 0 ? '#start' : '#rescan');
    await choose(page, '#scannerPhoto', file);
    await expectCard(page, card);
    const ratio = await page.locator('#frozen').evaluate(canvas => canvas.width / canvas.height);
    assert.ok(Math.abs(ratio - (portrait ? 0.75 : 4 / 3)) < 0.01, 'snapshot must preserve the photo aspect ratio');
    await page.locator('#next').click();
    assert.equal(await page.locator('#count').innerText(), `2 / ${card.symbolIds.length}`);
    if (index === 0) {
      await enterScanner(page, '#rescan');
      await choose(page, '#scannerPhoto', file);
      await expectCard(page, card);
    }
  }

  const unreadable = [
    [await photo(page, []), /pola|marker/i],
    [await photo(page, ['CT001', 'CT002']), /satu kartu|beberapa|lebih dari satu/i],
    [{name: 'rusak.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('unreadable')}, /dibuka|format/i],
    [{name: 'kosong.png', mimeType: 'image/png', buffer: Buffer.alloc(0)}, /dibuka|format|kosong/i],
  ];
  await enterScanner(page, '#rescan');
  const requestsBeforeRetry = await page.evaluate(() => window.cameraRequests);
  for (const [index, [file, expectedMessage]] of unreadable.entries()) {
    await choose(page, index === 0 ? '#scannerPhoto' : '#photoRetry', file);
    await page.locator('#photoRetry').waitFor({state: 'visible'});
    assert.match(await page.locator('#photoMessage').innerText(), expectedMessage);
    assert.equal(await page.locator('#resultPanel').isVisible(), false);
  }

  await choose(page, '#photoRetry', await photo(page, [cards[0].id]));
  await expectCard(page, cards[0]);
  await page.locator('#back').click();
  assert.equal(await page.locator('#home').isVisible(), true);
  assert.equal(await page.locator('#start').evaluate(button => document.activeElement === button), true);
  assert.equal(await page.evaluate(() => window.cameraRequests), requestsBeforeRetry);

  const sample = await photo(page, [cards[0].id]);

  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraRequests++;
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const stream = canvas.captureStream();
      window.testTrack = stream.getVideoTracks()[0];
      canvas.getContext('2d').fillRect(0, 0, 320, 240);
      return stream;
    };
  });
  await page.locator('#start').click();
  await page.waitForFunction(() => document.getElementById('video').srcObject?.active);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: true, configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await page.locator('#searchTitle').innerText(), 'Pemindaian dijeda');
  assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended');
  await choose(page, '#scannerPhoto', sample);
  await expectCard(page, cards[0]);
  assert.equal(await page.evaluate(() => window.cameraRequests), requestsBeforeRetry + 1);
  await page.locator('#back').click();

  await page.locator('#start').click();
  await page.waitForFunction(() => document.getElementById('video').srcObject?.active);
  const picker = await openPicker(page, '#scannerPhoto');
  assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended');
  await picker.setFiles([]);
  assert.equal(await page.locator('#retry').innerText(), 'Lanjutkan pindai');
  await choose(page, '#scannerPhoto', sample);
  await expectCard(page, cards[0]);
  assert.equal(await page.evaluate(() => window.cameraRequests), requestsBeforeRetry + 2);
  assert.deepEqual(unexpectedRequests, [], 'gallery must process images locally');
  assert.deepEqual(errors, []);
  console.log('PASS gallery: six cards, JPEG/PNG, retries, denied/paused/active camera to photo, canceled picker, no uploads or camera restart');
} finally {
  await browser.close();
}
