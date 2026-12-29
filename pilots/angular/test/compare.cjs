const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('fs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await browser.newPage({ viewport: { width: 1320, height: 850 } });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('PAGEERROR', e.message.slice(0, 280));
  });
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('400 (Bad Request)'))
      errors.push(m.text().slice(0, 350));
  });
  const angular = 'http://127.0.0.1:4200/explore',
    vue = 'http://127.0.0.1:5173/explore';
  const rows = p.locator('.clickable-row'),
    svg = p.locator('.chart-panel svg'),
    boxes = rows.locator('input');
  const button = (name) => p.getByRole('button', { name, exact: true });
  const read = async () => {
    await rows.first().waitFor();
    return rows.evaluateAll((rs) =>
      rs.map((r) => [...r.querySelectorAll('.num')].map((td) => td.textContent.trim())),
    );
  };
  const params = '?dimension=video&metric=watch_complete_rate&range=30d&granularity=day';
  try {
    await p.goto(vue + params);
    const ref = await read();
    console.log('Vue', ref.length, ref[0]);
    await p.goto(angular + params);
    assert.deepEqual(await read(), ref);
    console.log(
      'Angular rows match',
      await p.locator('.filter-bar select').evaluateAll((es) => es.map((e) => e.value)),
    );
    await svg.waitFor();
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await p.locator('.score-grid').waitFor();
    await svg.waitFor();
    assert.equal(await p.locator('.chart-panel .legend-item').count(), 2);
    const download = async (name) => {
      const [d] = await Promise.all([p.waitForEvent('download'), button(name).click()]);
      return fs.readFileSync(await d.path(), 'utf8').split('\r\n');
    };
    assert.equal((await download('导出对比 CSV')).length, 32);
    await boxes.nth(2).check();
    await boxes.nth(3).check();
    await p.locator('.clickable-row input:disabled').first().waitFor();
    assert(await boxes.nth(4).isDisabled());
    await svg.waitFor();
    await p.locator('.score-grid button').first().click();
    await p.locator('.score-grid button[aria-pressed=true]').waitFor();
    await svg.focus();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    await p.waitForURL(/day=\d/);
    await rows.first().waitFor();
    let day = new URL(p.url()).searchParams.get('day');
    console.log('day', day);
    assert.equal(await p.locator('.chart-panel .data-table tbody tr').count(), 30);
    assert.equal(await p.locator('.score-grid button').count(), 4);
    const daily = await read();
    assert((await p.locator('.original').getAttribute('href')).includes('day=' + day));
    assert((await download('导出当前表 CSV'))[1].includes(day));
    await button('清除联动').click();
    await rows.first().waitFor();
    await rows.first().locator('button').first().click();
    await p.locator('dialog svg').waitFor();
    await button('加入对比').click();
    await p.locator('.clickable-row input:checked').waitFor();
    await button('切换深色主题').click();
    await p.locator('html[data-theme=dark]').waitFor();
    for (const width of [320, 390, 820, 1320]) {
      await p.setViewportSize({ width, height: 870 });
      await p.waitForTimeout(350);
      const dw = await p.evaluate(() => document.documentElement.scrollWidth);
      console.log(width, dw);
      assert(dw <= width + 1);
    }
    await p.goto(vue + params + '&day=' + day);
    assert.deepEqual(await read(), daily);
    await p.goto(angular);
    await rows.first().waitFor();
    await rows.first().locator('button').first().click();
    await boxes.first().waitFor();
    await p.locator('.filter-bar select').nth(2).selectOption('7d');
    await p.locator('.filter-bar select').nth(3).selectOption('week');
    await rows.first().waitFor();
    await p.goto(angular + params);
    await rows.first().waitFor();
    await p.getByLabel('只看异常', { exact: false }).check();
    await p.waitForFunction((n) => document.querySelectorAll('.clickable-row').length < n, ref.length);
    await svg.click({ position: { x: 185, y: 85 } });
    await p.waitForURL(/day=\d/);
    await rows.first().waitFor();
    await svg.click({ position: { x: 185, y: 85 } });
    await p.waitForURL((url) => !url.searchParams.has('day'));
    await rows.first().waitFor();
    await p.goto(angular + params + '&day=2000-01-01');
    await p.locator('.error-block').waitFor();
    await button('清除联动').click();
    await rows.first().waitFor();
    assert.deepEqual(errors, []);
    console.log('OK');
  } catch (e) {
    console.log(p.url(), (await p.locator('body').innerText()).slice(0, 380));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
