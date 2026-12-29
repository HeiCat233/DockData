// Use the static frontend served by NestJS. All writes go to the disposable SQLite instance.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const port = 34258;
const base = 'http://127.0.0.1:' + port;
async function run() {
  const api = spawn(process.execPath, ['apps/api/dist/main.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_PATH: ':memory:',
      SEED_ON_START: 'true',
      SEED_ANALYST_PASSWORD: 'analyst123',
      SEED_REVIEWER_PASSWORD: 'reviewer123',
      COOKIE_SECURE: 'false',
    },
  });
  let browser, p;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('API startup timed out')), 20000);
      api.stdout.on('data', (b) => {
        if (b.toString().includes('listening on')) {
          clearTimeout(timer);
          resolve();
        }
      });
      api.once('exit', () => {
        clearTimeout(timer);
        reject(Error('Isolated API did not start'));
      });
      api.once('error', reject);
      api.stderr.on('data', (msg) => console.error(msg.toString().slice(0, 200)));
    });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    p.setDefaultTimeout(5500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text());
        console.log(m.text().slice(0, 180));
      }
    });
    const el = (s) => p.locator(s);
    const btn = (name) => p.getByRole('button', { name, exact: true });
    const nav = (name) => p.locator('nav').getByText(name, { exact: true }).click();
    const wait = (s) => el(s).first().waitFor();
    const message = (text) => el('.inline-message').filter({ hasText: text }).waitFor();
    const login = async (name) => {
      await btn('登录').click();
      await el('.demo-accounts button').filter({ hasText: name }).click();
      await el('.form-stack button').click();
      await btn('退出').waitFor();
    };
    await p.goto(base);
    await p.locator("dock-root dock-report").waitFor();
    await wait('.kpi-card');
    assert.equal(await el('.kpi-card').count(), 4);
    await btn('近 7 天').click();
    await p.waitForURL(/range=7d/);
    await wait('.kpi-card');
    await btn('周').click();
    await p.waitForURL(/granularity=week/);
    await wait('.kpi-card');
    await btn('日').click();
    await p.waitForURL(/granularity=day/);
    await wait('.bar-row');
    await el('.bar-row').first().click();
    await btn('清除分类').click();
    await wait('.kpi-card');
    await btn('运行诊断').click();
    await wait('.diagnosis-panel');
    await Promise.all([p.waitForEvent('download'), btn('导出 CSV').click()]);
    await el('.rank').first().click();
    await wait('dialog[open] .drawer-panel svg');
    await btn('关闭视频详情').click();
    await p.getByText('返回报告', { exact: true }).click();
    await wait('.kpi-card');
    await el('.chart-panel svg').focus();
    await p.keyboard.press('Enter');
    await p.waitForURL(/explore.*day=\d/);
    await wait('.clickable-row');
    await nav('指标报告');
    await wait('.kpi-card');
    await el('.kpi-card').nth(1).click();
    await p.waitForURL(/metric=watch_complete_rate/);
    await btn('预警中心').click();
    await el('.notice-row').first().click();
    await wait('dialog[open] .drawer-panel svg');
    await btn('关闭视频详情').click();
    console.log('Report, drilldown and alerts passed');
    await nav('链路实验室');
    await wait('.trace-row');
    await btn('下一页').click();
    await el('.pager span').filter({ hasText: '2 /' }).waitFor();
    await btn('上一页').click();
    await login('reviewer');
    await btn('提交事件').click();
    await btn('关闭登录窗口').click();
    await btn('退出').click();
    await login('analyst');
    await btn('提交事件').click();
    await message('已提交事件');
    await el('.scenario-card').filter({ hasText: '失败' }).first().click();
    await btn('重放这条失败事件').waitFor();
    await btn('预警中心').click();
    await el('.notice-row').filter({ hasText: '链路处理失败' }).click();
    await p.waitForURL(/status=failed/);
    await btn('重放这条失败事件').click();
    await message('重放完成');
    await btn('对账中心').click();
    await btn('运行一次对账').click();
    await message('对账完成');
    await wait('.quality-banner');
    console.log('Read-only, login, manual event, failure, replay and reconciliation passed');
    await nav('口径治理');
    await wait('.rule-form input');
    await el('.rule-form input').first().fill('90');
    await btn('预览影响').click();
    await wait('.impact-box');
    assert((await el('.impact-box').innerText()).includes('90%'));
    await btn('保存草稿').click();
    await message('已保存草稿');
    await btn('发布并重算').click();
    await message('已发布');
    await btn('重算当前版本').click();
    await message('重算完成');
    await p.reload();
    await wait('.rule-form input');
    assert.equal(await el('.rule-form input').first().inputValue(), '90');
    console.log('Draft, impact, publish and recalculate passed');
    for (const [page, selector] of [
      ['report', '.kpi-card'],
      ['pipeline', '.trace-row'],
      ['rules', '.rule-form input'],
    ]) {
      await p.goto(base + '/' + page);
      await wait(selector);
      for (const width of [320, 390, 820, 1366]) {
        await p.setViewportSize({ width, height: 850 });
        await p.waitForTimeout(300);
        const gap = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(gap <= 1, page + ' overflow at ' + width + ' by ' + gap);
      }
    }
    await btn('退出').click();
    await btn('登录').waitFor();
    assert.deepEqual(errors, []);
    console.log('All checks passed');
  } catch (e) {
    if (p) console.log(p.url(), (await p.locator('body').innerText()).slice(0, 450));
    throw e;
  } finally {
    await browser?.close();
    api.kill();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
