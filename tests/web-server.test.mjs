import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { ROOT, renderSite } from '../scripts/build.mjs';
import { startSiteServer } from '../server.mjs';

test('Node website, file watching and browser refresh events', { timeout: 20000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ai-commerce-web-'));
  for (const name of ['页面模板', '数据', '报告交互.js', '当前模式交互.js', '无障碍模式交互.js', '成本模块交互.js', '规模成本交互.js', 'AI电商BP交互.js', '战略与文化交互.js', '汇报版交互.js']) {
    cpSync(join(ROOT, name), join(root, name), { recursive: true });
  }
  const download = 'outputs/ai_video_cost_20261118/AI视频生产成本测算.xlsx';
  cpSync(join(ROOT, download), join(root, download), { recursive: true });
  const scaleDownload = 'outputs/01a1f46f-36e5-72a3-b23d-b05461ee27af/AI视频生产_十档规模成本测算.xlsx';
  cpSync(join(ROOT, scaleDownload), join(root, scaleDownload), { recursive: true });
  const site = startSiteServer({ root, port: 0 });
  await once(site.server, 'listening');
  const base = `http://127.0.0.1:${site.server.address().port}`;
  t.after(async () => { await site.close(); rmSync(root, { recursive: true, force: true }); });
  const text = async (path = '/') => (await fetch(base + encodeURI(path))).text();
  const stream = await fetch(base + '/__dev/events');
  const reader = stream.body.getReader();
  let pending = '';
  async function event() {
    const deadline = setTimeout(() => { void reader.cancel(); }, 4000);
    try {
      while (!pending.includes('\n\n')) {
        const result = await reader.read();
        assert.equal(result.done, false, 'expected refresh event before timeout');
        pending += new TextDecoder().decode(result.value);
      }
      const end = pending.indexOf('\n\n');
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 2);
      return JSON.parse(frame.slice('data: '.length));
    } finally { clearTimeout(deadline); }
  }
  const initial = await event();

  await t.test('serves all pages and Excel; rejects private paths and unsupported methods', async () => {
    for (const [path, buffer] of renderSite(root)) {
      const response = await fetch(base + '/' + encodeURI(path));
      assert.equal(response.status, 200);
      if (path.endsWith('.html')) {
        const html = await response.text();
        assert.match(html, /data-live-reload/);
        assert.equal(html.replace(/<script data-live-reload>[\s\S]*?<\/script>\n/, ''), buffer.toString());
        assert.equal(response.headers.get('cache-control'), 'no-store');
      } else {
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), buffer);
      }
    }
    for (const path of ['/missing.html', '/package.json', '/.git/config', '/数据/当前模式/财务模型输入.json', '/%2e%2e%2fREADME.md']) {
      assert.equal((await fetch(base + encodeURI(path))).status, 404);
    }
    assert.equal(await text('/healthz'), 'ok\n');
    assert.equal((await fetch(base + '/', { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  });

  await t.test('template edits rebuild pages and send a refresh event', async () => {
    const source = join(root, '页面模板/项目入口.html');
    writeFileSync(source, readFileSync(source, 'utf8') + '\n<div id="live-template-check">自动刷新验证</div>');
    const changed = await event();
    assert.notEqual(changed.revision, initial.revision);
    assert.match(await text(), /id="live-template-check"/);
  });

  await t.test('direct HTML edits are immediately previewed', async () => {
    writeFileSync(join(root, 'index.html'), '<!doctype html><html><body>direct-html-check</body></html>');
    await event();
    assert.match(await text(), /direct-html-check/);
  });

  await t.test('invalid data keeps last successful page, and fixing it rebuilds', async () => {
    const source = join(root, '数据/当前模式/财务模型输入.json');
    const original = readFileSync(source, 'utf8');
    writeFileSync(source, '{ invalid');
    // Wait for the 150 ms rebuild debounce before checking the retained snapshot.
    await new Promise((done) => setTimeout(done, 400));
    assert.match(await text(), /direct-html-check/);
    writeFileSync(source, original);
    await event();
    assert.match(await text(), /live-template-check/);
    assert.doesNotMatch(await text(), /direct-html-check/);
  });
  await reader.cancel();
});
