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
const shown = (value, digits = 2) => (value < 0 ? '−' : '') + Math.abs(value).toFixed(digits);
const has = (piece) => assert.ok(text.includes(piece), `模板应包含「${piece}」`);
const f = finance.inputs, base = bp.baseline;

test('commission is split 70 / 15 / 15 and users pay nothing for videos', () => {
  assert.equal(base.commission_share_user_pct + base.commission_share_channel_pct + base.commission_share_company_pct, 100);
  assert.equal(base.commission_share_channel_pct, base.commission_share_company_pct);
  const m = model(), u = m.perUser;
  assert.equal(m.shareSide, base.commission_share_channel_pct);
  near(m.commissionPerVideo, 0.770587, 1e-6);
  near(m.commissionPerUser, 23.1176, 1e-4);
  near(u.user.commission, 16.1823, 1e-4);
  near(u.user.total, u.user.commission);
  near(u.channel.total, 3.4676, 1e-4);
  near(u.company.commission, u.channel.commission);
  // 三方佣金加起来就是整个佣金池，没有多分也没有少分。
  near(u.user.commission + u.channel.commission + u.company.commission, m.commissionPerUser);
  near(m.history.user + 2 * m.history.side, m.history.commission, 1e-6);
  near(m.history.commission, 362586.76, 0.01);
});

test('company income is commission + 0.5% service fee on confirmed GMV + all ad revenue', () => {
  const m = model(), c = m.perUser.company;
  near(m.confirmedPerUser, 288.9702, 1e-4);
  near(c.fee, m.confirmedPerUser * 0.005);
  near(c.fee, 1.4449, 1e-4);
  near(c.ad, 6);
  near(model({ ecpm: base.ecpm_low }).perUser.company.ad, 3);
  near(model({ ecpm: base.ecpm_high }).perUser.company.ad, 9);
  near(c.income, c.commission + c.fee + c.ad);
  near(c.income, 10.9125, 1e-4);
  near(m.incomeSumPerUser, 30.5625, 1e-4);
  near(m.history.fee, f.paid_GMV_CNY * f.GMV_confirmation_rate * 0.005);
  // 服务费、广告不影响用户与渠道商公司。
  const other = model({ feePct: 1, ecpm: 80 });
  near(other.perUser.user.total, m.perUser.user.total);
  near(other.perUser.channel.total, m.perUser.channel.total);
});

test('generation cost is charged to the company only, on either cost basis', () => {
  const m = model(), c = m.perUser.company;
  near(m.costPerVideo, 0.431046, 1e-6);
  near(c.cost, 12.9314, 1e-4);
  near(c.net, c.income - c.cost);
  near(c.net, -2.0189, 1e-4);
  const onDemand = model({ basis: 'on_demand' }).perUser.company;
  near(onDemand.cost, 7.5);
  near(onDemand.net, 3.4125, 1e-4);
  // 打平所需 eCPM：代回模型后公司余额应为 0。
  near(m.breakevenEcpm, 53.4593, 1e-4);
  near(model({ ecpm: m.breakevenEcpm }).perUser.company.net, 0, 1e-9);
});

test('monthly totals scale linearly with active users', () => {
  const m = model(), big = model({ users: 1000000 });
  for (const [party, field] of [['user', 'total'], ['channel', 'total'], ['company', 'income'], ['company', 'cost'], ['company', 'net']]) {
    near(big.monthly[party][field], m.monthly[party][field] * 100, 1e-3);
    near(m.monthly[party][field], m.perUser[party][field] * base.active_users, 1e-6);
  }
});

test('baseline figures written in the template match the model', () => {
  const m = model(), u = m.perUser, onDemand = model({ basis: 'on_demand' }).perUser.company;
  const oldPrice = 0.47;
  [
    `+${shown(u.user.commission)}`, `+${shown(u.channel.commission)}`, `+${shown(u.company.fee)}`, `+${shown(u.company.ad)}`,
    `每月收入合计${shown(u.company.income)}`, `带货这层每月收入+${shown(u.company.commission + u.company.fee)}`,
    `三项收入合计${shown(u.company.income)}`, shown(-u.company.cost), `扣成本后，每个用户每月${shown(u.company.net)}`,
    `扣掉后广告公司是 ${shown(u.company.net)} 元`, `每月 ${shown(onDemand.cost)} 元），扣成本后是 +${shown(onDemand.net)} 元`,
    `三方共收入 ${shown(m.incomeSumPerUser)} 元`, `带来 ${shown(m.incomeSumPerUser)} 元收入`,
    `带来 ${shown(m.commissionPerUser)} 元商品佣金`, `商品佣金 ${shown(m.commissionPerUser)} 元、服务费 ${shown(u.company.fee)} 元`,
    `每条平均 ${shown(m.commissionPerVideo * base.commission_share_user_pct / 100, 4)} 元`, `30 条 × ${shown(m.costPerVideo, 4)} 元`,
    `确收 GMV ${shown(m.confirmedPerUser)} 元`,
    `eCPM 到 ${shown(m.breakevenEcpm, 1)} 元才打平`, `eCPM 要到 ${shown(m.breakevenEcpm, 1)} 元才能打平`,
    `差 ${shown(-u.company.net)} 元`,
    `佣金合计 ${shown(m.history.user / 10000)} 万元，平均每个账号 ${shown(m.history.user / m.history.accounts)} 元`,
    `15% 对应 ${shown(m.history.side / 10000)} 万元，月均 ${shown(m.history.side / 30000)} 万元`,
    `佣金 ${shown(m.history.side / 10000)} 万元、服务费 ${shown(m.history.fee / 10000)} 万元`,
    `公司每月收入 ${shown(u.company.income)} 万元，扣生成成本后 ${shown(u.company.net)} 万元`,
    `${shown(m.history.commission / 10000)}万元`,
    `约 ${Math.round(m.history.videosPerAccountMonth)} 条视频`,
    // 与原方案（0.47 元 / 条卖视频、渠道商公司 30%）的对比数字。
    `原方案每月要付 ${shown(oldPrice * 30)} 元`, `原来每月 ${shown(oldPrice * 30)} 元的视频收入`,
    `从 ${shown(u.user.commission - oldPrice * 30)} 元变成 ${shown(u.user.commission)} 元`,
    `每个用户每月 ${shown(m.commissionPerUser * 0.3)} 元`,
    `占成功生成的 ${shown(m.receiveRate * 100, 1)}%`, `历史 ${shown(m.receiveRate * 100, 1)}% 的领取率`,
    `约 ${shown(f.selling_videos_deduplicated / f.received_videos * 100, 1)} 条出单`,
    `${shown(f.selling_accounts / f.receiving_accounts * 100, 1)}% 的领取账号出过单`,
    `佣金约少 ${shown(100 / (f.GMV_confirmation_rate * 100), 1)}%`,
  ].forEach(has);
  assert.doesNotMatch(text, /示例|分成比例/, '广告不再分成，模板不应残留示例分成的说法');
});

test('cost-alignment risk quotes the current cost module', () => {
  const usable = costs.videos * (1 - costs.wastePct / 100);
  const fixed = costs.rackCount * costs.rackMonthlyPrice + costs.bandwidthMonthly;
  const servers = costs.aiCount * costs.aiPrice * (1 - costs.aiResidualPct / 100) / costs.aiMonths;
  const capacity = costs.storagePB * costs.TBPerPB;
  const disks = (capacity * costs.ssdShare * costs.ssdPrice + capacity * (1 - costs.ssdShare) * costs.hddPrice) * (1 - costs.diskResidualPct / 100) / costs.diskMonths;
  const total = costs.token + fixed + servers + disks;
  has(`${shown(total / costs.videos, 4)} 元 / 生成条`);
  has(`${shown(total / usable, 4)} 元 / 可用条`);
  const low = model({ cost: total / costs.videos }).perUser.company.cost, high = model({ cost: total / usable }).perUser.company.cost;
  has(`从 ${shown(model().perUser.company.cost)} 元升到 ${shown(low)}–${shown(high)} 元`);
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
