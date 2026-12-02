import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { renderSite } from '../scripts/build.mjs';

const load = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const growth = JSON.parse(load('../数据/战略与文化/增长路径.json'));
const script = load('../战略与文化交互.js');
const template = load('../页面模板/战略与文化.html');
const context = vm.createContext({ DATA: { growth } });
vm.runInContext(script.slice(0, script.indexOf('/* ---- 以下为页面交互')) + '\nglobalThis.model = growthModel;', context);
const model = context.model;
const text = template.replace(/<[^>]*>/g, '');
const has = (piece) => assert.ok(text.includes(piece), `模板应包含「${piece}」`);

test('growth path: 160k IDs, about 10k active (~6%), then 20–50x and 100x', () => {
  const m = model(), [now, next, far] = growth.stages;
  assert.equal(growth.current.active, now.high);
  assert.equal(m.idsPerActive, 16);
  assert.equal(Math.round(m.activeShare * 100), growth.current.active_share_pct);
  assert.deepEqual(JSON.parse(JSON.stringify(m.multiples)), [[20, 50], [100, 100]]);
  assert.ok(now.high < next.low && next.high < far.low);
});

test('node example: nodes needed = people ÷ people per node, rounded up', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(model().nodes)), [[4000, 10000], [400000, 1000000]]);
  assert.deepEqual(JSON.parse(JSON.stringify(model(30).nodes)), [[6667, 16667], [666667, 1666667]]);
  const { min, max, step, users_per_node: base } = growth.node_example;
  assert.ok(min <= base && base <= max && (base - min) % step === 0);
});

test('template numbers match the growth data', () => {
  for (const piece of ['16 万个 ID', '约 1 万活跃', '占 6%', '20～50 万活跃用户', '2000～5000 万用户',
    '放大 20～50 倍，再放大 100 倍', '4,000～10,000', '40～100 万']) has(piece);
  // 「现在」的圆点：一个圆点 = 1 万个 ID，其中一个是活跃。
  assert.equal(template.match(/<div class="pgrid"[^>]*>(.*?)<\/div>/s)[1].match(/<i/g).length, 16);
  assert.equal(template.match(/<i class="hot">/g).length, 1);
  assert.match(template, /id="iNode" min="10" max="200" step="10" value="50"/);
});

test('every item of the outline appears on the page', () => {
  for (const piece of ['业务驱动', '技术开展，依赖外部刺激', '团队传统思维', '依赖渠道商或大 BD',
    '超级 App', '无障碍 App', '切片业务', '游戏', '电商', 'AI 直播陪跑', 'AI 客服', 'AI 运营', 'AI 驱动',
    'AI 系统打穿准入门槛', '把专业团队的能力封装进无障碍 App',
    '农村包围城市', '从农村切入，以网格员、小组长为节点，建立分布式增长网络',
    'diffusion', 'AI 能力全员扩散，市场业务从全员中扩散裂变',
    '电商平台', 'MCN', '收益双轨制', '供应链', '游戏平台',
    '创新', '开放', '结果价值', '信任', '尊重']) has(piece);
});

test('page is built as a deck with its own tab, shared navigation script and in-page links', () => {
  const files = renderSite();
  const html = files.get('战略与文化.html').toString();
  assert.match(html, /<a href="战略与文化\.html" aria-current="page">战略与文化<\/a>/);
  assert.match(html, /<body data-mode="strategy">/);
  assert.match(html, /deck:on/);
  assert.match(html, /"growth":\{/);
  for (const name of ['AI电商BP.html', 'index.html', '当前模式.html']) {
    assert.match(files.get(name).toString(), /href="战略与文化\.html"/);
  }
  // 两个汇报页共用同一份翻页脚本。
  assert.match(files.get('AI电商BP.html').toString(), /deck:on/);
  const ids = new Set([...template.matchAll(/<section[^>]* id="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(ids.size, 11);
  for (const [, target] of template.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(target), `锚点 #${target} 应存在`);
});
