import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = JSON.parse(readFileSync(new URL('../数据/成本模块/成本测算输入.json', import.meta.url), 'utf8'));
const script = readFileSync(new URL('../成本模块交互.js', import.meta.url), 'utf8');
const context = vm.createContext({ DATA: { costs: source }, document: { querySelectorAll: () => [] } });
vm.runInContext(script.slice(0, script.indexOf('const diskResidualFactor=')) + '\nglobalThis.model = costModel;', context);
const model = context.model;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≈ ${expected}`);

test('20% waste allocates existing spending over 80% usable output without billing twice', () => {
  const base = model(), noWaste = model({ wastePct: 0 });
  assert.equal(base.valid, true);
  near(base.total, 77846 + 23000 + 18750 + 1000000 / 60);
  near(base.total, noWaste.total);
  near(base.cash, noWaste.cash);
  near(base.equipment.total, noWaste.equipment.total);
  near(base.waste.usableVideos, 366939.2);
  near(base.waste.wastedVideos, 91734.8);
  near(base.waste.token, 15569.2);
  near(base.waste.monthly, base.total * .2);
  near(base.waste.annual, base.waste.monthly * 12);
  near(base.views.combined.unit, noWaste.views.combined.unit / .8);
  near(base.waste.unit, base.unit - noWaste.unit);
  assert.equal(base.views.combined.unit.toFixed(4), '0.3713');
  assert.equal(base.views.token.unit.toFixed(4), '0.2121');
  near(noWaste.waste.monthly, 0);
});

test('waste follows production equipment costs and volume; two device amounts stay unknown', () => {
  const base = model(), added = model({ applicationCapex: 360000, storageHeadCapex: 120000 });
  near(added.total - base.total, 12000);
  near(added.waste.monthly - base.waste.monthly, 2400);
  const addedNoWaste = model({ applicationCapex: 360000, storageHeadCapex: 120000, wastePct: 0 });
  near(added.total, addedNoWaste.total);
  near(added.cash, addedNoWaste.cash);
  near(added.unit, addedNoWaste.unit / .8);
  near(added.views.combined.unit, (base.combined + 12000) / base.monthlyVideos);
  assert.deepEqual(Array.from(base.missing), ['applicationCapex', 'storageHeadCapex']);
  assert.equal(added.missing.length, 0);
  near(added.cash, base.cash);
  near(model({ videos: 917348 }).unit, base.unit / 2);
  near(model({ wastePct: 50 }).unit, model({ wastePct: 0 }).unit * 2);
});

test('excluded cloud fees cannot reenter production costs through old overrides or exports', () => {
  const base = model();
  const result = model({ cloudFixedAnnual: 120000, dataWorksAnnual: 24000, otherCloudMonthly: 10000 });
  near(result.total, base.total);
  near(result.cash, base.cash);
  near(result.unit, base.unit);
  near(result.waste.monthly, base.waste.monthly);
  for (const key of ['cloudFixedAnnual', 'dataWorksAnnual', 'otherCloudMonthly']) assert.equal(key in result.inputs, false);
  assert.doesNotMatch(JSON.stringify(result.details), /云固定费用|DataWorks|其他云按量费用/);
  assert.equal(model({ applicationCapex: 0, storageHeadCapex: 0 }).missing.length, 0);
});

test('invalid waste rates cannot produce finite-looking usable costs', () => {
  for (const wastePct of [-1, 100, 101, '', null, 'abc', Infinity]) assert.equal(model({ wastePct }).valid, false, String(wastePct));
  for (const wastePct of [0, 20, 20.5, 99.99]) {
    const result = model({ wastePct });
    assert.equal(result.valid, true);
    assert.ok(Number.isFinite(result.unit));
  }
});
