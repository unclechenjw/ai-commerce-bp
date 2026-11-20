// The same pure model is used by the page, downloadable snapshots and verification.
function scaleCostModel(base, config, volume) {
  const b={...base},s={...config},errors=[];
  const required={months:1,videos:1,token:0,aiCount:1,aiPrice:0,aiMonths:1,storagePB:0,TBPerPB:1,rawFactor:1,ssdShare:0,ssdPrice:0,hddPrice:0,diskMonths:1,rackCount:0,rackMonthlyPrice:0,bandwidthG:0,bandwidthMonthly:0,applicationMonths:1,storageHeadMonths:1,aiResidualPct:0,diskResidualPct:0,wastePct:0};
  const check=(obj,key,min,max=Infinity,optional=false)=>{
    const v=obj[key];
    if(v===null||v===undefined||String(v).trim()===''){if(optional){obj[key]=null;return;}errors.push(key);return;}
    const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)errors.push(key);else obj[key]=n;
  };
  for(const [k,min] of Object.entries(required))check(b,k,min,['aiResidualPct','diskResidualPct'].includes(k)?100:k==='ssdShare'?1:k==='wastePct'?99.999999:Infinity);
  for(const k of ['applicationCapex','storageHeadCapex'])check(b,k,0,Infinity,true);
  for(const [k,min,max] of [['days',1,366],['efficiencyPct',0.01,1000],['reservePct',0,1000],['interestPct',0,100],['capitalPct',0,100],['prepayMonths',0,120],['marginPct',0,99.99]])check(s,k,min,max);
  for(const k of ['extraFixed','extraUnit'])check(s,k,0,Infinity,true);
  for(const [k,options] of Object.entries({period:['day','month'],basis:['generated','usable'],rackMode:['proportional','whole'],storageMode:['fixed','proportional'],bandwidthMode:['fixed','proportional']}))if(!options.includes(s[k]))errors.push(k);
  if(![0,1].includes(Number(s.retainFleet)))errors.push('retainFleet');
  if(!Number.isFinite(Number(volume))||Number(volume)<=0)errors.push('volume');
  if(!Number.isInteger(b.aiCount))errors.push('aiCount');
  if(errors.length)return {valid:false,errors:[...new Set(errors)]};
  const ceil=n=>Math.ceil(n-1e-10);
  const usableRate=1-b.wastePct/100,monthlyTarget=Number(volume)*(s.period==='day'?s.days:1);
  const generated=monthlyTarget/(s.basis==='usable'?usableRate:1),usable=generated*usableRate;
  const baselineGenerated=b.videos/b.months,baselineToken=b.token/b.months,tokenUnit=b.token/b.videos;
  const scale=generated/baselineGenerated,capacityPerServer=baselineGenerated/b.aiCount*s.efficiencyPct/100;
  const theoretical=generated/capacityPerServer*(1+s.reservePct/100);
  const requiredServers=ceil(theoretical),servers=Math.max(requiredServers,Number(s.retainFleet)?b.aiCount:0);
  const rackEquivalent=servers*b.rackCount/b.aiCount,racks=ceil(rackEquivalent);
  const rackCost=(s.rackMode==='whole'?racks:rackEquivalent)*b.rackMonthlyPrice;
  const diskFactor=s.storageMode==='proportional'?scale:1,bandFactor=s.bandwidthMode==='proportional'?scale:1;
  const baseDiskTB=b.storagePB*b.TBPerPB*b.rawFactor,diskTB=baseDiskTB*diskFactor;
  const ssdCapex=diskTB*b.ssdShare*b.ssdPrice,hddCapex=diskTB*(1-b.ssdShare)*b.hddPrice,diskCapex=ssdCapex+hddCapex;
  const serverCapex=servers*b.aiPrice,serverDep=serverCapex*(1-b.aiResidualPct/100)/b.aiMonths;
  const ssdDep=ssdCapex*(1-b.diskResidualPct/100)/b.diskMonths,hddDep=hddCapex*(1-b.diskResidualPct/100)/b.diskMonths;
  const applicationDep=b.applicationCapex===null?null:b.applicationCapex/b.applicationMonths;
  const storageHeadDep=b.storageHeadCapex===null?null:b.storageHeadCapex/b.storageHeadMonths;
  const tokenCost=generated*tokenUnit,bandwidthCost=b.bandwidthMonthly*bandFactor;
  const extraVariable=s.extraUnit===null?null:generated*s.extraUnit;
  const monthlyCash=tokenCost+rackCost+bandwidthCost+(s.extraFixed??0)+(extraVariable??0);
  const depreciation=serverDep+ssdDep+hddDep+(applicationDep??0)+(storageHeadDep??0);
  const equipment=serverCapex+diskCapex+(b.applicationCapex??0)+(b.storageHeadCapex??0);
  const capitalPrincipal=equipment*s.capitalPct/100,prepayPrincipal=tokenCost*s.prepayMonths;
  const equipmentInterest=capitalPrincipal*s.interestPct/100/12,workingInterest=prepayPrincipal*s.interestPct/100/12;
  const interest=equipmentInterest+workingInterest,totalExInterest=monthlyCash+depreciation,total=totalExInterest+interest;
  const addedServers=Math.max(servers-b.aiCount,0),removedServers=Math.max(b.aiCount-servers,0);
  const originalDisk=baseDiskTB*(b.ssdShare*b.ssdPrice+(1-b.ssdShare)*b.hddPrice);
  const incrementalCapex=addedServers*b.aiPrice+Math.max(diskCapex-originalDisk,0);
  const details=[
    {key:'tokenCost',label:'AI Token',kind:'随生成量变化',value:tokenCost},
    {key:'rackCost',label:'机柜及电费',kind:s.rackMode==='whole'?'按整柜阶梯变化':'随服务器同比',value:rackCost},
    {key:'bandwidthCost',label:'机房带宽',kind:s.bandwidthMode==='fixed'?'固定月费':'随生成量同比',value:bandwidthCost},
    {key:'extraFixed',label:'其他生产月费（人工、维修等）',kind:'固定月费／待补',value:s.extraFixed},
    {key:'extraVariable',label:'其他按量生产费用',kind:'按生成量／待补',value:extraVariable},
    {key:'serverDep',label:'生产服务器折旧损耗',kind:'随整台服务器变化',value:serverDep},
    {key:'ssdDep',label:'SSD硬盘折旧损耗',kind:s.storageMode==='fixed'?'保留现有容量':'容量同比估算',value:ssdDep},
    {key:'hddDep',label:'机械硬盘折旧损耗',kind:s.storageMode==='fixed'?'保留现有容量':'容量同比估算',value:hddDep},
    {key:'applicationDep',label:'应用服务器折旧损耗',kind:'固定配置／待补',value:applicationDep},
    {key:'storageHeadDep',label:'存储机头折旧损耗',kind:'固定配置／待补',value:storageHeadDep},
    {key:'equipmentInterest',label:'设备资金成本',kind:'假设资金占用',value:equipmentInterest},
    {key:'workingInterest',label:'Token预付资金成本',kind:'假设垫付期',value:workingInterest}
  ];
  const fixedCost=(s.storageMode==='fixed'?(ssdDep+hddDep):0)+(s.bandwidthMode==='fixed'?bandwidthCost:0)+(applicationDep??0)+(storageHeadDep??0)+(s.extraFixed??0);
  return {valid:true,volume:Number(volume),settings:s,inputs:b,baselineGenerated,baselineToken,tokenUnit,scale,generated,usable,generatedDaily:generated/s.days,usableDaily:usable/s.days,waste:generated-usable,theoretical,requiredServers,servers,addedServers,removedServers,capacityPerServer,plannedLoad:generated/(servers*capacityPerServer),rackEquivalent,racks,diskTB,bandwidthG:b.bandwidthG*bandFactor,serverCapex,diskCapex,ssdCapex,hddCapex,equipment,incrementalCapex,capitalPrincipal,prepayPrincipal,startupFunding:equipment+prepayPrincipal,tokenCost,rackCost,bandwidthCost,extraVariable,serverDep,ssdDep,hddDep,applicationDep,storageHeadDep,monthlyCash,depreciation,equipmentInterest,workingInterest,interest,totalExInterest,total,fixedCost,unitGenerated:total/generated,unitUsable:total/usable,unitExInterest:totalExInterest/usable,unitCash:monthlyCash/usable,priceAtMargin:total/usable/(1-s.marginPct/100),annualTotal:total*12,details,missing:details.filter(d=>d.value===null).map(d=>d.label)};
}

// Browser UI. A separate calculator keeps the original historical cost page intact.
if(typeof document!=='undefined'&&document.getElementById('scaleResults')){
  const originalBase=DATA.costs.inputs,originalSettings=DATA.scale.defaults;
  const settingsFields=Array.from(document.querySelectorAll('[data-scale-key]'));
  const baseFields=Array.from(document.querySelectorAll('[data-base-key]'));
  let activeRows=[],activeSelected=null;
  const display=(v,d=2)=>v===null?'待补':fmt(v,d);
  const seed=()=>{
    settingsFields.forEach(e=>e.value=originalSettings[e.dataset.scaleKey]??'');
    baseFields.forEach(e=>e.value=originalBase[e.dataset.baseKey]??'');
    $('scaleSelected').value='15000';
  };
  const read=()=>({base:{...originalBase,...Object.fromEntries(baseFields.map(e=>[e.dataset.baseKey,e.value===''?null:Number(e.value)]))},settings:{...originalSettings,...Object.fromEntries(settingsFields.map(e=>[e.dataset.scaleKey,e.value===''?null:e.value]))}});
  const conditions=s=>`${s.period==='day'?'每日':'每月'}${s.basis==='generated'?'生成总量':'可用量'} · 每月${s.days}天 · 效率${s.efficiencyPct}% · 余量${s.reservePct}%`;
  function drawCost(rows){
    const series=[{name:'含资金成本 / 可用视频',color:C.teal,values:rows.map(r=>({x:Math.log10(r.volume),y:r.unitUsable}))},{name:'不含资金成本 / 可用视频',color:C.navy,values:rows.map(r=>({x:Math.log10(r.volume),y:r.unitExInterest}))}];
    lines('scaleChart',series,{xmin:3,xmax:6,xFormat:x=>compact(10**x),yFormat:y=>fmt(y,2),height:290,title:'十档产量的已知单条成本；横轴产量使用对数刻度，纵轴元每条可用视频'});
    legend('scaleLegend',series);
  }
  function render(){
    const {base,settings}=read();
    const rows=DATA.scale.tiers.map(q=>scaleCostModel(base,settings,q)),selected=scaleCostModel(base,settings,Number($('scaleSelected').value));
    const bad=rows.find(r=>!r.valid)||(!selected.valid?selected:null);
    $('scaleError').hidden=!bad;
    if(bad){$('scaleError').textContent='参数无效，请检查标红的字段。产量、使用期和效率须大于0，废片率与目标利润率须小于100%。';activeRows=[];activeSelected=null;$('scaleResults').hidden=true;$('scaleCsv').disabled=true;$('scaleJson').disabled=true;[...settingsFields,...baseFields,$('scaleSelected')].forEach(e=>e.setAttribute('aria-invalid',String(bad.errors.includes(e.dataset.scaleKey||e.dataset.baseKey||(e.id==='scaleSelected'?'volume':'')))));return;}
    [...settingsFields,...baseFields,$('scaleSelected')].forEach(e=>e.removeAttribute('aria-invalid'));
    $('scaleResults').hidden=false;$('scaleCsv').disabled=false;$('scaleJson').disabled=false;activeRows=rows;activeSelected=selected;
    const r=selected;
    $('scaleBasis').textContent=conditions(settings);
    $('scaleSummary').textContent=`${compact(r.volume)}条${settings.period==='day'?'/天':'/月'}${settings.basis==='generated'?'生成量':'可用量'}：规划${fmt(r.servers,0)}台生产服务器，预计每月可用${fmt(r.usable,0)}条。`;
    $('scaleUnit').innerHTML=fmt(r.unitUsable,4)+' <small>元 / 可用视频</small>';
    $('scaleTotal').innerHTML=money(r.total);
    $('scaleCash').innerHTML=money(r.monthlyCash);
    $('scaleCapital').innerHTML=money(r.equipment);
    $('scaleIncrement').innerHTML=money(r.incrementalCapex);
    $('scaleStatus').textContent=`已知项目小计；${r.missing.length?`待补${r.missing.length}项：${r.missing.join('、')}。`:'所列输入已补齐，仍需核对费用完整性。'}资金年率${fmt(Number(settings.interestPct),1)}%是测算假设。`;
    $('scaleCapacity').textContent=`90台对应每月${fmt(originalBase.videos/originalBase.months,0)}条生成量。当前输入推算单台每月${fmt(r.capacityPerServer,1)}条，规划负载${pct(r.plannedLoad,1)}；这是相对样本效率的排产比例，未经压测。`;
    $('scaleInfrastructure').textContent=`生产服务器${fmt(r.servers,0)}台（较当前新增${fmt(r.addedServers,0)}台，缩减${fmt(r.removedServers,0)}台）；机柜当量${fmt(r.rackEquivalent,2)}柜、整柜需求${fmt(r.racks,0)}柜；原始硬盘${fmt(r.diskTB,1)}TB、带宽${fmt(r.bandwidthG,2)}G。存储与带宽的承载上限未验证。`;
    $('scaleTierBody').innerHTML=rows.map(x=>`<tr${x.volume===r.volume?' class="scale-active"':''}><th scope="row"><button class="scale-row" data-tier="${x.volume}" aria-label="查看${x.volume}档明细">${fmt(x.volume,0)}</button></th><td>${fmt(x.servers,0)}</td><td>${fmt(x.rackEquivalent,2)} / ${fmt(x.racks,0)}</td><td>${fmt(x.monthlyCash/10000,2)}</td><td>${fmt(x.depreciation/10000,2)}</td><td>${fmt(x.interest/10000,2)}</td><td>${fmt(x.total/10000,2)}</td><td>${fmt(x.unitGenerated,4)}</td><td><b>${fmt(x.unitUsable,4)}</b></td><td>${fmt(x.equipment/10000,2)}</td><td>${fmt(x.incrementalCapex/10000,2)}</td></tr>`).join('');
    $('scaleTierHeading').textContent=`产量档位（条/${settings.period==='day'?'天':'月'}，${settings.basis==='generated'?'含废片生成量':'可用量'}）`;
    $('scaleDetails').innerHTML=r.details.map(d=>`<tr><th scope="row">${esc(d.label)}</th><td>${esc(d.kind)}</td><td>${display(d.value)}</td><td>${display(d.value===null?null:d.value*12)}</td><td>${display(d.value===null?null:d.value/r.usable,4)}</td></tr>`).join('')+`<tr class="total"><th scope="row">已知成本合计（含资金成本）</th><td>未填项不计入小计</td><td>${fmt(r.total)}</td><td>${fmt(r.annualTotal)}</td><td>${fmt(r.unitUsable,4)}</td></tr>`;
    $('scaleFunding').innerHTML=[['生产服务器采购估值',r.serverCapex],['硬盘采购估值',r.diskCapex],['应用服务器采购额',base.applicationCapex],['存储机头采购额',base.storageHeadCapex],['已知设备总投入',r.equipment],['相对当前设备新增采购',r.incrementalCapex],['设备计息本金',r.capitalPrincipal],['Token预付本金',r.prepayPrincipal],['从零配置资金需求（设备＋Token垫付）',r.startupFunding]].map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td>${display(v)}</td></tr>`).join('');
    $('scaleDecision').textContent=`每月现金运营小计${fmt(r.monthlyCash)}元；含折旧、不含资金成本${fmt(r.totalExInterest)}元。按${fmt(Number(settings.marginPct),0)}%的目标成本利润率，已知成本覆盖价为${fmt(r.priceAtMargin,4)}元/可用视频（成本÷(1−利润率)）。未含待补费用、税费、销售渠道费用与利润分成，不等于最终报价。`;
    $('scalePlateau').textContent=`在本次条件下，从最低档到最高档，含资金成本的单条可用视频成本由${fmt(rows[0].unitUsable,4)}元降至${fmt(rows.at(-1).unitUsable,4)}元。Token的单位费用为${fmt(r.tokenUnit,4)}元/生成视频；新增服务器仍带来采购、折旧与机柜电费，规模扩大后单价不会趋近于零。`;
    $('scaleChartBasis').textContent=`横轴：${settings.period==='day'?'日产':'月产'}${settings.basis==='generated'?'生成':'可用'}视频 / 条（对数刻度）。纵轴：元 / 可用视频。来源：当前项目最近30天样本及本页假设；不是历史价格走势。`;
    drawCost(rows);
  }
  function download(kind){
    if(!activeRows.length)return;
    const snapshot={asOf:DATA.scale.asOf,scope:'已知成本估算，含假设资金成本；未知项目未计入。静态Excel仅反映初始基准，当前调整请使用本导出。',conditions:conditions(activeSelected.settings),base:activeSelected.inputs,settings:activeSelected.settings,selected:activeSelected,tiers:activeRows};
    let content;
    if(kind==='json')content=JSON.stringify(snapshot,null,2);
    else{
      const fields=[['档位','volume'],['月生成量','generated'],['月可用量','usable'],['生产服务器台数','servers'],['较当前增购台数','addedServers'],['缩减台数','removedServers'],['机柜当量','rackEquivalent'],['整柜需求','racks'],['存储TB','diskTB'],['带宽G','bandwidthG'],['设备总投入元','equipment'],['新增采购元','incrementalCapex'],['月现金运营元','monthlyCash'],['月折旧元','depreciation'],['月资金成本元','interest'],['月已知成本元','total'],['元每生成视频','unitGenerated'],['元每可用视频','unitUsable'],...activeRows[0].details.map(d=>[d.label+'元每月',d.key])];
      const csv=v=>'"'+String(v??'待补').replaceAll('"','""')+'"';
      content='\ufeff'+[['口径',snapshot.conditions],['假设',`废片率${snapshot.base.wastePct}%；资金年率${snapshot.settings.interestPct}%；存储${snapshot.settings.storageMode}；带宽${snapshot.settings.bandwidthMode}；机柜${snapshot.settings.rackMode}`],['未计入项目',activeSelected.missing.join('、')],['所有输入与完整过程','请同时导出试算JSON'],fields.map(f=>f[0]),...activeRows.map(x=>fields.map(([,key])=>Object.hasOwn(x,key)?x[key]:x.details.find(d=>d.key===key)?.value))].map(row=>row.map(csv).join(',')).join('\r\n');
    }
    const url=URL.createObjectURL(new Blob([content],{type:kind==='json'?'application/json':'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`视频规模成本_${DATA.scale.asOf}.${kind}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  seed();
  [...settingsFields,...baseFields,$('scaleSelected')].forEach(e=>e.addEventListener('input',render));
  $('scaleReset').addEventListener('click',()=>{seed();render();});
  $('scaleTierBody').addEventListener('click',e=>{const button=e.target.closest('[data-tier]');if(button){$('scaleSelected').value=button.dataset.tier;render();}});
  $('scaleCsv').addEventListener('click',()=>download('csv'));$('scaleJson').addEventListener('click',()=>download('json'));
  initReport({renderAll:render,snapshot:()=>({asOf:DATA.scale.asOf,...read(),selected:activeSelected,tiers:activeRows}),ids:[],persistDraft:false,api:{scaleCostModel}});
}
