const COST = DATA.costs;
const COST_DEFAULTS = COST.inputs;
const COST_OPTIONAL = ['cloudFixedAnnual','dataWorksAnnual','otherCloudMonthly','applicationCapex','storageHeadCapex'];
const COST_LABELS = {videos:'最近一个月视频产量',token:'最近一个月Token费用',bandwidthMonthly:'5G带宽月费',aiPrice:'每台生产服务器采购额',aiMonths:'生产服务器测算月数',aiResidualPct:'生产服务器期末残值率',diskResidualPct:'硬盘期末残值率',ssdPrice:'SSD单价',hddPrice:'机械盘单价',diskMonths:'硬盘分摊月数',rawFactor:'原始容量放大倍数',cloudFixedAnnual:'云固定年费',dataWorksAnnual:'DataWorks年费',otherCloudMonthly:'其他云按量月费',applicationCapex:'应用服务器采购额',storageHeadCapex:'存储机头采购额'};
const COST_FIELDS = Array.from(document.querySelectorAll('[data-cost-key]'));

function costModel(overrides={}){
  const inputs={...COST_DEFAULTS,...overrides},errors=[];
  for(const key of Object.keys(COST_LABELS)){
    const value=inputs[key],blank=value===null||value===undefined||String(value).trim()==='';
    if(COST_OPTIONAL.includes(key)&&blank){inputs[key]=null;continue;}
    const positive=['videos','aiMonths','diskMonths','rawFactor'].includes(key);
    if(blank||!Number.isFinite(Number(value))||Number(value)<(positive?1:0)||(['videos','aiMonths','diskMonths'].includes(key)&&!Number.isInteger(Number(value))))errors.push(COST_LABELS[key]);
    else if(['aiResidualPct','diskResidualPct'].includes(key)&&Number(value)>100)errors.push(COST_LABELS[key]);
    else inputs[key]=Number(value);
  }
  if(errors.length)return {valid:false,errors,inputs};
  const n=inputs,monthlyVideos=n.videos/n.months;
  const aiCapex=n.aiCount*n.aiPrice,ssdTB=n.storagePB*n.TBPerPB*n.rawFactor*n.ssdShare,hddTB=n.storagePB*n.TBPerPB*n.rawFactor*(1-n.ssdShare),ssdCapex=ssdTB*n.ssdPrice,hddCapex=hddTB*n.hddPrice;
  const aiResidual=aiCapex*n.aiResidualPct/100,aiDepreciable=aiCapex-aiResidual,aiDep=aiDepreciable/n.aiMonths,diskResidualFactor=1-n.diskResidualPct/100;
  const details=[
    {name:'AI Token',type:'按量费用',monthly:n.token/n.months},
    {name:'机柜及电费',type:'固定月费',monthly:n.rackCount*n.rackMonthlyPrice},
    {name:'5G机房网络带宽',type:'固定月费',monthly:n.bandwidthMonthly},
    {name:'90台生产服务器',type:'折旧损耗',monthly:aiDep},
    {name:'SSD硬盘',type:'折旧损耗',monthly:ssdCapex*diskResidualFactor/n.diskMonths},
    {name:'机械硬盘',type:'折旧损耗',monthly:hddCapex*diskResidualFactor/n.diskMonths},
  ];
  const optionalRows=[
    {key:'cloudFixedAnnual',name:'云固定费用（不含DataWorks）',type:'固定月费',divisor:12},
    {key:'dataWorksAnnual',name:'DataWorks',type:'固定月费',divisor:12},
    {key:'otherCloudMonthly',name:'其他云按量费用',type:'按量费用',divisor:1},
    {key:'applicationCapex',name:'应用服务器',type:'折旧损耗',divisor:n.applicationMonths},
    {key:'storageHeadCapex',name:'存储机头（不含硬盘）',type:'折旧损耗',divisor:n.storageHeadMonths},
  ];
  for(const row of optionalRows)details.push({name:row.name,type:row.type,monthly:n[row.key]===null?null:n[row.key]/row.divisor});
  const sum=type=>details.filter(r=>r.type===type&&r.monthly!==null).reduce((s,r)=>s+r.monthly,0);
  const variable=sum('按量费用'),fixedCash=sum('固定月费'),depreciation=sum('折旧损耗'),cash=variable+fixedCash,total=cash+depreciation;
  const token=n.token/n.months,otherVariable=n.otherCloudMonthly??0,fixed=fixedCash+depreciation,combined=token+fixed;
  const views=Object.fromEntries(Object.entries({token,fixedCash,depreciation,fixed,combined,otherVariable,total}).map(([key,monthly])=>[key,{monthly,period:monthly*n.months,annual:monthly*12,unit:monthly/monthlyVideos}]));
  return {valid:true,inputs:n,details,monthlyVideos,variable,fixedCash,depreciation,cash,total,token,otherVariable,fixed,combined,views,unit:total/monthlyVideos,annual:total*12,periodCost:total*n.months,missing:COST_OPTIONAL.filter(k=>n[k]===null),equipment:{aiCapex,aiResidual,aiDepreciable,aiDep,ssdTB,hddTB,ssdCapex,hddCapex,total:aiCapex+ssdCapex+hddCapex+(n.applicationCapex??0)+(n.storageHeadCapex??0)}};
}
const diskResidualFactor=n=>1-n.diskResidualPct/100;
function currentCost(){return costModel(Object.fromEntries(COST_FIELDS.map(el=>[el.dataset.costKey,el.value])));}
const costCell=value=>value===null?'待补':fmt(value,2);
const costRow=(cells,total=false)=>`<tr${total?' class="cost-total"':''}>${cells.map((cell,i)=>`<${i?'td':'th scope="row"'}>${esc(cell)}</${i?'td':'th'}>`).join('')}</tr>`;
function renderCost(){
  const m=currentCost(),state=$('costInputStatus');
  COST_FIELDS.forEach(el=>el.setAttribute('aria-invalid',String(!m.valid&&m.errors.includes(COST_LABELS[el.dataset.costKey]))));
  state.classList.toggle('bad',!m.valid);
  if(!m.valid){
    state.textContent='请填写有效数值：'+m.errors.join('、')+'。产量与分摊月数须为正整数，费用可为0，残值率须在0%—100%，容量倍数至少为1。';
    ['costHeroUnit','costComplete','costHeroVideos','costMonthly','costCash','costDep','costVolume','costTokenUnit','costFixedUnit','costCombinedUnit','costTotalUnit','costRecurringCash','costServerLoss','costServerResidual','costServerBase'].forEach(id=>$(id).textContent='参数待修正');
    ['costGroups','costTokenSummary','costFixedSummary','costDetails','costEquipment','costBudget','costScenarios'].forEach(id=>$(id).innerHTML='');$('costStructure').innerHTML='';
    $('costScopeStatus').textContent='存在无效或缺失的必填参数，请在参数测算中修正后查看结果。';$('costIncrement').textContent='请先修正产量参数。';return;
  }
  const n=m.inputs,eq=m.equipment,pending=m.missing.length;
  $('costHeroUnit').innerHTML=fmt(m.views.combined.unit,4)+' <small>元 / 条</small>';
  $('costRecurringCash').textContent=`${fmt(m.cash,2)}元/月，平均${fmt(m.cash/m.monthlyVideos,4)}元/条（不含设备折旧和新购款）`;
  $('costServerLoss').textContent=`${fmt(eq.aiDep,2)}元/月 · ${fmt(eq.aiDep/m.monthlyVideos,4)}元/条`;
  $('costServerResidual').textContent=`${fmt(eq.aiResidual,2)}元（期末${fmt(n.aiResidualPct,1)}%）`;
  $('costServerBase').textContent=`${fmt(eq.aiDepreciable,2)}元 ÷ ${n.aiMonths}个月`;
  $('costHeroVideos').textContent=fmt(n.videos,0)+' 条';
  $('costComplete').textContent=pending?`待补${pending}项`:'列示金额已补齐';
  $('costMonthly').innerHTML=money(m.combined);$('costCash').innerHTML=money(m.fixedCash);$('costDep').innerHTML=money(m.depreciation);$('costVolume').innerHTML=money(m.token);
  for(const [id,key] of [['costTokenUnit','token'],['costFixedUnit','fixed'],['costCombinedUnit','combined'],['costTotalUnit','total']])$(id).textContent=fmt(m.views[key].unit,4);
  state.textContent=pending?`已计入当前填写的费用，仍有${pending}项待补：${m.missing.map(k=>COST_LABELS[k]).join('、')}。空白不表示零成本。`:'五项待补金额均已填写。当前结果覆盖列示基础设施，仍未计入人工、维修及未列服务。';
  $('costScopeStatus').textContent=state.textContent;
  $('costIncrement').textContent=`当前产量下，每条成本增加约${fmt(10000/m.monthlyVideos,4)}元。`;
  const summaryRow=(name,monthly,total=false)=>costRow([name,fmt(monthly,2),fmt(monthly*12,2),fmt(monthly/m.monthlyVideos,4)],total);
  $('costTokenSummary').innerHTML=summaryRow('仅 AI Token',m.token,true);
  $('costFixedSummary').innerHTML=summaryRow('固定月费',m.fixedCash)+summaryRow('设备折旧损耗',m.depreciation)+summaryRow('固定成本合计',m.fixed,true);
  $('costGroups').innerHTML=summaryRow('① 仅 AI Token',m.token)+summaryRow('② 固定成本含折旧损耗',m.fixed)+summaryRow('③ Token + 固定成本',m.combined,true)+costRow(['另加：其他云按量费用',...(n.otherCloudMonthly===null?['待补','待补','待补']:[fmt(m.otherVariable,2),fmt(m.otherVariable*12,2),fmt(m.otherVariable/m.monthlyVideos,4)])])+summaryRow('含已填其他按量费的已知小计',m.total,true);
  $('costDetails').innerHTML=m.details.map(r=>costRow([r.name,r.type,costCell(r.monthly),costCell(r.monthly===null?null:r.monthly*12),r.monthly===null?'待补':fmt(r.monthly/m.monthlyVideos,4)])).join('')+costRow(['已计项目小计','',fmt(m.total,2),fmt(m.annual,2),fmt(m.unit,4)],true);
  const erows=[['生产服务器',`${n.aiCount}台`,eq.aiCapex,n.aiMonths,n.aiResidualPct,eq.aiResidual,eq.aiDep],['SSD硬盘',`${fmt(eq.ssdTB,0)}TB`,eq.ssdCapex,n.diskMonths,n.diskResidualPct,eq.ssdCapex*n.diskResidualPct/100,eq.ssdCapex*diskResidualFactor(n)/n.diskMonths],['机械硬盘',`${fmt(eq.hddTB,0)}TB`,eq.hddCapex,n.diskMonths,n.diskResidualPct,eq.hddCapex*n.diskResidualPct/100,eq.hddCapex*diskResidualFactor(n)/n.diskMonths],['应用服务器','待补数量',n.applicationCapex,n.applicationMonths,0,n.applicationCapex===null?null:0,n.applicationCapex===null?null:n.applicationCapex/n.applicationMonths],['存储机头','不含上述硬盘',n.storageHeadCapex,n.storageHeadMonths,0,n.storageHeadCapex===null?null:0,n.storageHeadCapex===null?null:n.storageHeadCapex/n.storageHeadMonths]];
  $('costEquipment').innerHTML=erows.map(([name,count,capex,months,residualPct,residual,dep])=>costRow([name,count,costCell(capex),fmt(months,0),fmt(residualPct,1)+'%',costCell(residual),costCell(dep)])).join('')+costRow(['已计设备估值','',fmt(eq.total,2),'','','',fmt(m.depreciation,2)],true);
  $('costScenarios').innerHTML=[[36,50],[60,30],[60,50]].map(([months,residual])=>{const dep=eq.aiCapex*(1-residual/100)/months,total=m.combined-eq.aiDep+dep;return costRow([`${months/12}年 / 期末残值${residual}%`,fmt(dep,2),fmt(total,2),fmt(total/m.monthlyVideos,4)]);}).join('');
  const budget=[['百炼 / Token（范围待核对）',n.token/n.months*12,COST.budget2027.bailian]];
  $('costBudget').innerHTML=budget.map(([name,annual,plan])=>costRow([name,fmt(annual,2),fmt(plan,2),fmt(plan-annual,2)])).join('');
  donut('costStructure',[{name:'AI Token',value:m.token,color:C.blue,label:fmt(m.token/10000,2)+'万元/月'},{name:'固定月费',value:m.fixedCash,color:C.mint,label:fmt(m.fixedCash/10000,2)+'万元/月'},{name:'折旧损耗',value:m.depreciation,color:C.lavender,label:fmt(m.depreciation/10000,2)+'万元/月'}],fmt(m.combined/10000,2),'万元 / 月','Token与固定成本合并的月度费用；不含其他云按量费用；单位万元/月');
}
function resetCost(){COST_FIELDS.forEach(el=>el.value=COST_DEFAULTS[el.dataset.costKey]??'');renderCost();}
function snapshot(){const m=currentCost();return {mode:'costs',reportDate:COST.reviewed_at,currency:'CNY',period:COST.period,calculation:m,source:DATA,notes:['金额空白为未知，非零成本','成本小计不等于公司完整经营成本','不与历史业务模型的0.25元假设自动替换或叠加']};}
function init(){
  COST_FIELDS.forEach(el=>{el.value=COST_DEFAULTS[el.dataset.costKey]??'';el.addEventListener('input',renderCost);});
  $('resetCost').addEventListener('click',resetCost);
  $('originalCost').textContent=DATA.originals['成本测算说明.md'];$('originalCostJson').textContent=JSON.stringify(COST,null,2);
  $('costCloudResources').innerHTML=COST.cloudResources.map(r=>costRow([r.category,r.account,r.resource,r.detail])).join('');
  initReport({renderAll:renderCost,snapshot,ids:COST_FIELDS.map(el=>el.id),api:{costModel,currentCost},persistDraft:false});
}
init();
