import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { renderSite } from '../scripts/build.mjs';

const load = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const finance = JSON.parse(load('../数据/当前模式/财务模型输入.json'));
const bp = JSON.parse(load('../数据/AI电商BP/BP测算假设.json'));
const costs = JSON.parse(load('../数据/成本模块/成本测算输入.json')).inputs;
const script = load('../AI电商BP交互.js');
const template = load('../页面模板/AI电商BP.html');
const context = vm.createContext({ DATA: { finance, bp } });
vm.runInContext(script.slice(0, script.indexOf('/* ---- 以下为页面交互')) + '\nglobalThis.model = bpModel;', context);
const model = context.model;
const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);
const text = template.replace(/<[^>]*>/g, '');
const shown = (value, digits = 2) => value.toFixed(digits);

test('per-user monthly income reproduces the 90-day finance model', () => {
  const m = model();
  near(m.commissionPerVideo, 0.770587, 1e-6);
  near(m.editorPerVideo, 0.539411, 1e-6);
  near(m.channelPerVideo, 0.231176, 1e-6);
  near(m.costPerVideo, 0.431046, 1e-6);
  near(m.perUser.user.commission, 16.1823, 1e-4);
  near(m.perUser.user.base, 2.0823, 1e-4);
  near(m.perUser.channel.base, 6.9353, 1e-4);
  near(m.perUser.company.base, 1.1686, 1e-4);
  near(model({ basis: 'on_demand' }).perUser.company.base, 6.6);
  // 90 天合计与财务模型整理.md 第 5 节一致。
  near(m.history.user, 32660.22, 0.01);
  near(m.history.channel, 108776.03, 0.01);
  near(m.history.company, 18329.01, 0.01);
  near(m.history.commission, 362586.76, 0.01);
});

test('ad pool is split completely and scales linearly with active users', () => {
  const m = model();
  near(m.adPerUser, 6);
  near(model({ ecpm: bp.baseline.ecpm_low }).adPerUser, 3);
  near(model({ ecpm: bp.baseline.ecpm_high }).adPerUser, 9);
  near(m.perUser.user.ad + m.perUser.channel.ad + m.perUser.company.ad, m.adPerUser);
  assert.equal(m.shareCompany, 50);
  near(m.adPool, 60000);
  const big = model({ users: 1000000 });
  for (const key of ['user', 'channel', 'company']) near(big.monthly[key].total, m.monthly[key].total * 100, 1e-3);
  near(m.monthly.user.total + m.monthly.channel.total + m.monthly.company.total, 161862.3, 0.1);
});

test('price bounds: both sides positive only between platform cost and editor commission', () => {
  const m = model();
  assert.ok(m.priceLower < bp.baseline.video_price && bp.baseline.video_price < m.priceUpper);
  assert.ok(model({ price: 0.55 }).perUser.user.base < 0);
  assert.ok(model({ price: 0.42 }).perUser.company.base < 0);
  // 调价只在用户与广告公司之间转移，不改变两者合计，也不影响渠道商公司。
  const a = model({ price: 0.45 }), b = model({ price: 0.5 });
  near(a.perUser.user.base + a.perUser.company.base, b.perUser.user.base + b.perUser.company.base);
  near(a.perUser.channel.base, b.perUser.channel.base);
});

test('baseline figures written in the template match the model', () => {
  const m = model(), u = m.perUser;
  const expected = [
    `+${shown(u.user.commission)}`, `−${shown(u.user.purchase)}`, `+${shown(u.user.base)}`, `+${shown(u.user.ad)}`, shown(u.user.total),
    `+${shown(u.channel.base)}`, `+${shown(u.channel.ad)}`, shown(u.channel.total),
    `+${shown(u.company.sales)}`, `−${shown(u.company.cost)}`, `+${shown(u.company.base)}`, `+${shown(u.company.ad)}`, shown(u.company.total),
    `共留 ${shown(m.baseSumPerUser)} 元`, `三方每月合计 ${shown((u.user.total + u.channel.total + u.company.total))} 万元`,
    `每月可留 ${shown(model({ basis: 'on_demand' }).perUser.company.base)} 元`,
    `每条平均 ${shown(m.editorPerVideo, 4)} 元`, `30 条 × ${shown(m.costPerVideo, 4)} 元`,
    `带来 ${shown(m.commissionPerVideo * 30)} 元商品佣金`,
    `合计留下 ${shown(m.history.user / 10000)} 万元`, `平均每个账号 ${shown(m.history.user / m.history.accounts)} 元`,
    `合计 ${shown(m.history.channel / 10000)} 万元，月均 ${shown(m.history.channel / 30000)} 万元`,
    `只留下 ${shown(m.history.company / 10000)} 万元`,
    `${shown(m.history.commission / 10000)}万元`,
    `${shown(m.priceLower, 4)}–${shown(m.priceUpper, 4)} 元 / 条`,
    `约 ${Math.round(m.history.videosPerAccountMonth)} 条视频`,
  ];
  for (const piece of expected) assert.ok(text.includes(piece), `模板应包含「${piece}」`);
  const f = finance.inputs;
  assert.ok(text.includes(`占成功生成的 ${shown(m.receiveRate * 100, 1)}%`));
  assert.ok(text.includes(`约 ${shown(f.selling_videos_deduplicated / f.received_videos * 100, 1)} 条出单`));
  assert.ok(text.includes(`${shown(f.selling_accounts / f.receiving_accounts * 100, 1)}% 的领取账号出过单`));
  assert.ok(text.includes(`确收 GMV ${shown(f.paid_GMV_CNY / f.received_videos * 30 * f.GMV_confirmation_rate)} 元`));
  assert.ok(text.includes(`每条倒亏 ${shown(1 - m.editorPerVideo)} 元`));
  assert.ok(text.includes(`佣金约少 ${shown(100 / (f.GMV_confirmation_rate * 100), 1)}%`));
});

test('cost-alignment risk quotes the current cost module', () => {
  const usable = costs.videos * (1 - costs.wastePct / 100);
  const fixed = costs.rackCount * costs.rackMonthlyPrice + costs.bandwidthMonthly;
  const servers = costs.aiCount * costs.aiPrice * (1 - costs.aiResidualPct / 100) / costs.aiMonths;
  const capacity = costs.storagePB * costs.TBPerPB;
  const disks = (capacity * costs.ssdShare * costs.ssdPrice + capacity * (1 - costs.ssdShare) * costs.hddPrice) * (1 - costs.diskResidualPct / 100) / costs.diskMonths;
  const total = costs.token + fixed + servers + disks;
  assert.ok(text.includes(`${shown(total / costs.videos, 4)} 元 / 生成条`));
  assert.ok(text.includes(`${shown(total / usable, 4)} 元 / 可用条`));
  const low = model({ cost: total / costs.videos }).priceLower, high = model({ cost: total / usable }).priceLower;
  assert.ok(text.includes(`从 ${shown(model().priceLower)} 元升到 ${shown(low)}–${shown(high)} 元`));
  assert.ok(high > model().priceUpper, '按可用条成本代入时已无可行售价');
});

test('BP page is built as a deck with the tab added to every page', () => {
  const files = renderSite();
  const page = files.get('AI电商BP.html').toString();
  assert.match(page, /<a href="AI电商BP\.html" aria-current="page">AI 电商 BP<\/a>/);
  assert.match(page, /font-family:'Kuaile'/);
  assert.equal((page.match(/<section class="scr/g) || []).length, 11);
  for (const name of ['index.html', '当前模式.html', '无障碍模式.html', '成本模块.html', '规模成本.html']) {
    assert.match(files.get(name).toString(), /<a href="AI电商BP\.html">AI 电商 BP<\/a>/, name);
  }
});
