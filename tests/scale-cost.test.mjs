import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const base=JSON.parse(readFileSync(new URL('数据/成本模块/成本测算输入.json',root))).inputs;
const config=JSON.parse(readFileSync(new URL('数据/成本模块/规模成本假设.json',root)));
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('规模成本交互.js',root),'utf8'),context);
const run=(q,s={},b={})=>context.scaleCostModel({...base,...b},{...config.defaults,...s},q);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),`${a} ≈ ${b}`);
test('current monthly production reconciles to existing 90-server model without interest',()=>{
  const r=run(458674,{period:'month',interestPct:0});
  assert.equal(r.servers,90);near(r.rackCost,18000);near(r.tokenCost,77846);
  near(r.total,136262.66666666666);near(r.usable,366939.2);near(r.equipment,2350000);
  assert.equal(r.incrementalCapex,0);assert.equal(r.missing.length,4);
});
test('all ten tiers scale machines both directions and preserve fixed storage/bandwidth',()=>{
  assert.deepEqual(config.tiers,[1000,5000,10000,15000,20000,50000,100000,200000,500000,1000000]);
  const machines=[6,30,59,89,118,295,589,1178,2944,5887];
  for(const [i,q] of config.tiers.entries()){
    const r=run(q),n=Math.ceil(q*30/458674*90);
    assert.equal(r.servers,machines[i]);assert.equal(r.servers,n);
    const token=q*30*77846/458674,cap=n*15000+1000000;
    near(r.total,token+n*200+5000+n*15000*.5/36+1000000/60+(cap+token)*.05/12);
    near(r.details.reduce((sum,d)=>sum+(d.value??0),0),r.total);
    near(r.unitUsable*r.usable,r.total);near(r.diskTB,2000);near(r.bandwidthCost,5000);
    near(r.incrementalCapex,Math.max(n-90,0)*15000);
    assert.ok(r.theoretical<=r.servers+1e-8);assert.ok(r.plannedLoad<=1+1e-8);
  }
});
test('daily/monthly and generated/usable targets describe the same physical work',()=>{
  const daily=run(10000),monthly=run(300000,{period:'month'}),usable=run(8000,{basis:'usable'});
  near(daily.total,monthly.total);near(daily.total,usable.total);
  const noWaste=run(10000,{}, {wastePct:0});near(noWaste.total,daily.total);near(daily.unitUsable,noWaste.unitUsable/.8);
});
test('server rounding, whole racks, reserve, retained fleet and alternative resources work',()=>{
  const exact=base.videos/base.aiCount;
  assert.equal(run(exact,{period:'month'}).servers,1);
  assert.equal(run(exact+.01,{period:'month'}).servers,2);
  assert.equal(run(1000,{rackMode:'whole'}).rackCost,4500);
  assert.equal(run(1000,{retainFleet:1}).servers,90);
  near(run(1000,{retainFleet:1}).rackCost,18000);
  const reserve=run(10000,{reservePct:20,efficiencyPct:50});assert.equal(reserve.servers,142);
  const linear=run(10000,{storageMode:'proportional',bandwidthMode:'proportional'});
  near(linear.diskTB,2000*300000/458674);near(linear.bandwidthCost,5000*300000/458674);
});
test('unknown differs from confirmed zero; depreciation, cash and interest are not duplicated',()=>{
  const baseline=run(10000),full=run(10000,{extraFixed:0,extraUnit:0},{applicationCapex:0,storageHeadCapex:0});
  assert.equal(full.missing.length,0);near(full.total,baseline.total);
  const add=run(10000,{extraFixed:2000,extraUnit:.02},{applicationCapex:360000,storageHeadCapex:60000});
  near(add.monthlyCash-baseline.monthlyCash,8000);near(add.depreciation-baseline.depreciation,11000);
  near(add.interest-baseline.interest,420000*.05/12);assert.equal(add.missing.length,0);
  near(run(10000,{interestPct:0}).total,baseline.totalExInterest);
  near(run(10000,{capitalPct:0,prepayMonths:0}).total,baseline.totalExInterest);
  near(baseline.startupFunding,baseline.equipment+baseline.tokenCost);
});
test('invalid inputs expose errors, including blank required values and 100% waste',()=>{
  for(const wastePct of [100,-1,null,'',NaN])assert.equal(run(1000,{}, {wastePct}).valid,false);
  for(const [key,value] of [['days',0],['efficiencyPct',0],['marginPct',100],['extraFixed',-1],['period','year'],['reservePct',-1],['interestPct',-1]])assert.equal(run(1000,{[key]:value}).valid,false);
  assert.equal(run(0).valid,false);assert.equal(run(1000,{interestPct:0,prepayMonths:0,extraFixed:0}).valid,true);
});
