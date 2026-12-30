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
    await wait('dock-creator');
    assert.equal(await el('.source-switch').inputValue(), 'real');
    await nav('数据管理');
    await login('分析账号');
    const { zipSync, strToU8 } = require('fflate');
    const sheet = (name, rows) => ({
      name,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(
        zipSync({
          'xl/worksheets/sheet1.xml': strToU8(
            '<worksheet><sheetData>' +
              rows
                .map(
                  (r, i) =>
                    '<row>' +
                    r
                      .map(
                        (v, j) =>
                          '<c r="' +
                          String.fromCharCode(65 + j) +
                          (i + 1) +
                          '" t="inlineStr"><is><t>' +
                          v +
                          '</t></is></c>',
                      )
                      .join('') +
                    '</row>',
                )
                .join('') +
              '</sheetData></worksheet>',
          ),
        }),
      ),
    });
    const sample = [
      sheet('days.xlsx', [
        '日期 投稿量 总播放量 总点赞量 总分享量 总评论量 5秒完播率 2秒跳出率 封面点击率 平均播放时长'.split(
          ' ',
        ),
        ...Array.from({ length: 9 }, (_, i) => [
          '2026-01-0' + (i + 1),
          0,
          i === 8 ? 90 : 10,
          1,
          0,
          0,
          '10%',
          '-',
          '0%',
          '7s',
        ]),
      ]),
      sheet('works.xlsx', [
        '作品名称 发布时间 体裁 审核状态 播放量 完播率 5s完播率 封面点击率 2s跳出率 平均播放时长 点赞量 分享量 评论量 收藏量 主页访问量 粉丝增量'.split(
          ' ',
        ),
        ...Array.from({ length: 7 }, (_, i) => [
          'private',
          '2026-01-0' + (i + 1) + ' 12:00:00',
          i === 6 ? '图文' : '视频',
          '自见',
          100,
          i ? 0.6 : 0.2,
          0.3,
          0,
          0,
          8,
          4,
          0,
          0,
          1,
          0,
          0,
        ]),
      ]),
    ];
    await el('input[type=file]').setInputFiles(sample);
    await p.getByText('新增 16 条', { exact: false }).waitFor();
    await el('input[type=file]').setInputFiles(sample);
    await p.getByText('跳过重复 16 条', { exact: false }).waitFor();
    await nav('指标报告');
    await wait('.metrics strong');
    assert.equal(await el('.metrics strong').first().innerText(), '170');
    await btn('近 7 天').click();
    await el('.metrics strong').filter({hasText:'150'}).waitFor();
    assert.equal(await el('.metrics strong').first().innerText(), '150');
    const chart = el('dock-creator dock-chart svg.line-chart');
    await chart.focus();
    await chart.press('ArrowRight');
    await chart.press('Enter');
    await el('.detail b').filter({hasText:'2026-01-04'}).waitFor();
    await btn('预警中心').click();
    await p.getByText('作品001 · 完播率偏低').click();
    await wait('.chosen');
    await el('input[type=checkbox]').nth(1).check();
    await el('.chosen').nth(1).waitFor();
    assert.equal(await el('.chosen').count(), 2);
    assert(!(await el('body').innerText()).includes('private'));
    for (const name of ['指标报告', '作品分析', '数据管理', '指标口径']) {
      await nav(name);
      for (const width of [320, 390, 820, 1366]) {
        await p.setViewportSize({ width, height: 850 });
        await p.waitForTimeout(160);
        const gap = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(gap <= 1, name + ' overflow ' + width + ' by ' + gap);
      }
    }
    await btn('退出').click();
    await btn('登录').waitFor();
    await el('.source-switch').selectOption('demo');
    await wait('dock-report .kpi-card');
    await el('.source-switch').selectOption('real');
    await wait('dock-creator .metrics strong');
    assert.equal(await el('.metrics strong').first().innerText(), '170');
    await el('.source-switch').selectOption('demo');
    await wait('dock-report .kpi-card');
    console.log('Real source, XLSX, anonymity, peer alerts, comparison and source isolation passed');
    await p.goto(base);
    await p.locator('dock-root dock-report').waitFor();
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
