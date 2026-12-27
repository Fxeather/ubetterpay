// Run against a local static server in a disposable Playwright context.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const origin = new URL(process.argv[2] || 'http://127.0.0.1:8000');
  assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname));
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [], assets = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => assets.push(request.url()));
    await page.goto(new URL('#film', origin).href);
    await page.evaluate(() => document.fonts.ready);
    const read = id => page.locator('#' + id).inputValue();
    const paste = text => page.locator('.paste textarea[data-target=to]').evaluate((el, value) => {
      const data = new DataTransfer();
      data.setData('text/plain', value);
      el.dispatchEvent(new ClipboardEvent('paste', {clipboardData:data, bubbles:true, cancelable:true}));
    }, text);

    await page.click('#g-to .rowhead');
    await paste('Studio North\nold@example.org');
    await paste('456 Broadway, Brooklyn, NY 10001');
    assert.equal(await read('toName'), 'Studio North');
    await paste('Studio 54');
    assert.equal(await read('toEmail'), '');
    assert.equal(await read('toAddr'), '');
    await page.click('#note button');
    assert.equal(await read('toEmail'), 'old@example.org');

    await page.click('#g-details .rowhead');
    await page.fill('#invNo', 'FX-009');
    await page.click('#manage');
    await page.getByRole('button', { name: '+ New' }).dblclick();
    await page.waitForSelector('#library[inert]', {state:'attached'});
    assert.equal(await read('invNo'), 'FX-010');
    assert.equal(await page.locator('.entry').count(), 2);
    await page.click('#g-details .rowhead');
    await page.fill('#invNo', 'FX-009');
    assert.ok(await page.isVisible('#numberHint'));
    await page.fill('#invNo', 'FX-010');
    await page.click('#manage');
    page.once('dialog', d => d.accept());
    await page.click('.current .dots');
    await page.click('#options button:last-child');
    await page.reload();
    await page.click('#manage');
    await page.getByRole('button', {name:'+ New'}).click();
    await page.waitForSelector('#library[inert]', {state:'attached'});
    assert.equal(await read('invNo'), 'FX-011');
    await page.fill('.editingItem .desc', 'Photography');
    await page.fill('.editingItem .qty', '1000');
    await page.fill('.editingItem .rate', '12345678.99');
    await page.click('#g-to .rowhead');
    await page.fill('#toName', 'Studio North');
    await page.fill('#toAddr', 'Feather\n91007\nSuite 3');
    const address = await page.evaluate(() => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-3000px;width:816px;visibility:hidden';
      box.append(document.querySelector('#frame .sheet').cloneNode(true));
      document.body.append(box);
      const {runs} = pageLayout(box.firstChild);
      box.remove();
      return runs.map(r => r.text);
    });
    const first = address.indexOf('91007');
    assert.ok(first > 0);
    assert.deepEqual(address.slice(first-1, first+2), ['Feather','91007','Suite 3']);
    const exportFile = async () => {
      const [file] = await Promise.all([page.waitForEvent('download'),page.click('.btn-export')]);
      assert.equal(await file.failure(), null);
      await page.waitForSelector('#doneClose');
      assert.equal(await page.locator('#done a, #done .ask').count(), 0);
      assert.ok(await page.isVisible('#doneAgain'));
      await page.click('#doneClose');
    };
    await exportFile();
    assert.ok(!assets.some(x => x.includes('/cjk/') || x.endsWith('/noto.js')));
    await page.fill('#toName', '上海外景摄影');
    await exportFile();
    assert.ok(assets.some(x => x.includes('/cjk/')));
    assert.ok(!assets.some(x => x.endsWith('/noto.js')));
    assert.deepEqual(errors, []);
    console.log('Invoice smoke tests passed');
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error); process.exitCode = 1});
