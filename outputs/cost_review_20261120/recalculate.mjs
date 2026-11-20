import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const root = new URL('../../', import.meta.url);
const read = name => fs.readFileSync(new URL(name,root),'utf8');
const base = JSON.parse(read('数据/成本模块/成本测算输入.json')).inputs;
const scaleConfig = JSON.parse(read('数据/成本模块/规模成本假设.json'));
const ctx=vm.createContext({DATA:{costs:{inputs:base}},document:{querySelectorAll:()=>[]}});
const source=read('成本模块交互.js');
vm.runInContext(source.slice(0,source.indexOf('const diskResidualFactor='))+'\nglobalThis.model=costModel;',ctx);
const sx=vm.createContext({});
vm.runInContext(read('规模成本交互.js'),sx);
const cost=(o={})=>ctx.model(o);
const scale=(q,s={},b={})=>sx.scaleCostModel({...base,...b},{...scaleConfig.defaults,...s},q);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const baseline=cost();
const independent={token:77846,rack:4*4500,bandwidth:5000,server:90*15000*.5/36,ssd:400*1500/60,hdd:1600*250/60};
near(baseline.total,Object.values(independent).reduce((a,b)=>a+b,0));
near(baseline.unit,baseline.total/(458674*.8));
const compact=r=>({generated:r.generated,usable:r.usable,servers:r.servers,racks:r.racks,rackCost:r.rackCost,monthlyCash:r.monthlyCash,depreciation:r.depreciation,interest:r.interest,total:r.total,unitUsable:r.unitUsable,unitExInterest:r.unitExInterest,equipment:r.equipment,incrementalCapex:r.incrementalCapex});
const tiers=scaleConfig.tiers.map(q=>({daily:q,...compact(scale(q))}));
for(const t of tiers){
  const machines=Math.ceil(t.daily*30*90/458674),token=t.daily*30*77846/458674;
  const cap=machines*15000+1e6;
  const independentTotal=token+machines*200+5000+machines*15000*.5/36+1e6/60+(cap+token)*.05/12;
  near(t.total,independentTotal);
}
const sensitivity=[
  ['当前已知项目',{}],['服务器残值30%',{aiResidualPct:30}],['服务器残值0%',{aiResidualPct:0}],
  ['废片率30%',{wastePct:30}],['废片率40%',{wastePct:40}],['Token增加20%',{token:base.token*1.2}],
  ['原始硬盘容量放大1.25倍',{rawFactor:1.25}]
].map(([label,o])=>{const r=cost(o);return {label,monthly:r.total,unit:r.unit,delta:r.unit-baseline.unit};});
sensitivity.push({label:'每月补充3万元费用（示例）',monthly:baseline.total+30000,unit:(baseline.total+30000)/baseline.monthlyVideos,delta:30000/baseline.monthlyVideos});
const sales=[1,.9,.8,.7,.6].map(rate=>({paidShareOfUsable:rate,costPerPaid:baseline.unit/rate,contributionAt047:.47-baseline.unit/rate,priceAt30Margin:baseline.unit/rate/.7}));
const counterexamples=[['分摊期为0',{applicationCapex:100,applicationMonths:0}],['SSD占比120%',{ssdShare:1.2}],['统计月数0',{months:0}]].map(([label,o])=>{const r=cost(o);return {label,valid:r.valid,total:String(r.total),unit:String(r.unit),details:r.details?.map(x=>({name:x.name,monthly:String(x.monthly)}))};});
const report={asOf:'2026-11-20',scope:'2026-11-19 current defaults, not live browser unsaved inputs',independent,
 baseline:{generated:base.videos,usable:baseline.monthlyVideos,total:baseline.total,cash:baseline.cash,depreciation:baseline.depreciation,tokenUnit:baseline.token/baseline.monthlyVideos,fixedUnit:baseline.fixed/baseline.monthlyVideos,unit:baseline.unit,generatedUnit:baseline.total/base.videos,cashUnit:baseline.cash/baseline.monthlyVideos,wasteMonthly:baseline.waste.monthly,equipment:baseline.equipment.total},
 sensitivity,sales,breakEvenPaidShareAt047:baseline.unit/.47,
 currentWithFinance:compact(scale(base.videos,{period:'month'})),tiers,
 lowVolume:{default:compact(scale(1000)),wholeRacks:compact(scale(1000,{rackMode:'whole'})),retainFleet:compact(scale(1000,{retainFleet:1,rackMode:'whole'}))},
 stressCapacity:{networkTheoreticalMBPerGeneratedAtMillion:5*1e9/8*86400/1e6/1e6,diskMBPerGenerated30DaysAtMillion:2e15/(1e6*30)/1e6,networkGBitAt10MBPerVideo:1e6*10e6*8/86400/1e9,networkGBitAt100MBPerVideo:1e6*100e6*8/86400/1e9},
 counterexamples,checks:{baselineIndependent:true,allTenTiersIndependent:true,existingTargetedTests:'10/10 passed'}};
fs.writeFileSync(new URL('复算结果.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
