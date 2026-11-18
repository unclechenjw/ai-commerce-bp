const F=DATA.finance.inputs;
function financeModel(price=.47,confirmation=F.GMV_confirmation_rate,cost=F.production_cost_per_success_CNY){
  const confirmed=F.paid_GMV_CNY*confirmation,total=confirmed*F.commission_rate,editor=total*F.editor_commission_share,channel=total*F.channel_commission_share,generation=F.generated_successfully*cost,purchase=F.received_videos*price;
  return {price,confirmation,cost,confirmed,total,editor,channel,generation,purchase,platform:purchase-generation,editorBalance:editor-purchase,joint:editor-generation,lower:generation/F.received_videos,upper:editor/F.received_videos};
}
const BASE=financeModel();
function financialState(){return financeModel(number('price',.47),number('confirmation',21)/100,number('generationCost',.25));}
function renderPriceBand(id,m,mini=false){
  const w=width(id),h=mini?67:225,L=mini?10:25,R=mini?10:25,T=mini?22:90,pw=w-L-R,M=Math.max(1.2,m.upper*1.08,m.lower*1.08),x=v=>L+v/M*pw;
  let out=rect(L,T,pw,mini?7:18,C.track);
  if(m.upper>m.lower)out+=rect(x(m.lower),T,x(m.upper)-x(m.lower),mini?7:18,C.teal,`双方正贡献：${fmt(m.lower,6)} < 售价 < ${fmt(m.upper,6)} 元 / 条`);
  if(!mini){out+=line(x(m.lower),T-28,x(m.lower),T+36,C.navy)+line(x(m.upper),T-28,x(m.upper),T+36,C.teal);out+=txt(L,30,'平台成本线',11,C.navy)+txt(L,52,fmt(m.lower,4)+' 元',19,C.navy,'start',580);out+=txt(w-R,30,'剪辑收入上限',11,C.teal,'end')+txt(w-R,52,fmt(m.upper,4)+' 元',19,C.teal,'end',580);out+=txt(w/2,173,m.upper>m.lower?'可行价差 '+fmt(m.upper-m.lower,4)+' 元 / 条':'当前无双方正贡献的价格交集',12,m.upper>m.lower?C.teal:C.red,'middle',550);}
  const mark=Math.min(M,Math.max(0,m.price));out+=`<circle cx="${x(mark)}" cy="${T+(mini?3.5:9)}" r="${mini?5:6}" fill="${C.amber}" stroke="white" stroke-width="2" data-tip="当前售价 ${fmt(m.price,2)} 元 / 条"/>`;
  for(let i=0;i<=4;i++)out+=txt(x(M*i/4),T+(mini?30:44),fmt(M*i/4,2),9,C.muted,'middle');
  svg(id,h,out,'视频价格上下限与当前售价；单位元 / 条');
}
function renderStatic(){
  renderPriceBand('heroBand',BASE,true);
  const ns=[F.generation_attempts,F.generated_successfully,F.received_videos,F.returned_videos,F.selling_videos_deduplicated];
  hbars('videoFunnel',ns.map((value,i)=>({name:['发起生成','成功生成','领取视频','回传视频','去重动销'][i],value,color:colors[i],detail:i?'上一步 '+pct(value/ns[i-1],2):'汇总起点'})),{title:'视频数量漏斗；横轴数量（条），纵轴视频阶段',right:110});
  const ac=[F.receiving_accounts,F.returning_accounts,F.selling_accounts];
  hbars('accountFunnel',ac.map((value,i)=>({name:['领取账号','回传账号','动销账号'][i],value,color:[C.blue,C.lavender,C.mint][i],detail:i?'领取基数 '+pct(value/ac[0],2):'汇总基数'})),{title:'账号数量漏斗；横轴账号数量（个），纵轴账号阶段',right:110,height:286});
  const w=width('cashFlow'),mobile=w<700,h=mobile?430:220,nodeW=mobile?Math.min(240,w-26):w*.19,nodeH=64;
  const pos=mobile?[[w/2-nodeW/2,5],[w/2-nodeW/2,103],[w/2-nodeW/2,201],[4,333],[w/2+8,333]]:[[4,73],[w*.265,73],[w*.525,73],[w*.79,15],[w*.79,133]];
  const boxes=[['支付 GMV',F.paid_GMV_CNY/10000,'按金额 × 21%'],['确收 GMV',BASE.confirmed/10000,'有效佣金率 × 8%'],['商品佣金',BASE.total/10000,'分配 100%'],['剪辑手佣金',BASE.editor/10000,'70%'],['渠道商佣金',BASE.channel/10000,'30%']];
  let flow='<defs><marker id="flow-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="${C.sage}"/></marker></defs>';
  [[0,1],[1,2],[2,3],[2,4]].forEach(([a,b])=>{const [x1,y1]=pos[a],[x2,y2]=pos[b],bw=mobile&&b>2?(w-24)/2:nodeW;let d;if(mobile)d=`M${x1+nodeW/2},${y1+nodeH} V${y2-18} H${x2+bw/2} V${y2-6}`;else d=`M${x1+nodeW},${y1+nodeH/2} H${x2-19} V${y2+nodeH/2} H${x2-6}`;flow+=`<path d="${d}" fill="none" stroke="${C.line}" stroke-width="2" marker-end="url(#flow-arrow)"/>`;});
  boxes.forEach((n,i)=>{const [x,y]=pos[i],bw=mobile&&i>2?(w-24)/2:nodeW;flow+=rect(x,y,bw,nodeH,[C.track,'#edf4fd','#f3effb',C.pale,'#fdf6e9'][i]);flow+=txt(x+14,y+20,n[0],10,C.muted)+txt(x+14,y+46,fmt(n[1],2),mobile&&i>2?20:24,i>2?C.teal:C.ink,'start',550);if(!mobile||i<3)flow+=txt(x+bw-9,y+20,n[2],9,C.muted,'end');else flow+=txt(x+bw-10,y+20,n[2],9,C.teal,'end');});
  svg('cashFlow',h,flow,'90天金额链路；支付GMV、确收GMV、商品佣金、剪辑手与渠道商分成；单位万元');
  donut('costDonut',[{name:'已领取对应生成成本',value:F.received_videos*.25,color:C.mint,label:fmt(F.received_videos*.25/10000,2)+' 万元 · 470,533 条'},{name:'未领取对应生成成本',value:(F.generated_successfully-F.received_videos)*.25,color:C.lavender,label:fmt((F.generated_successfully-F.received_videos)*.25/10000,2)+' 万元 · 340,753 条'}],fmt(BASE.generation/10000,2),'万元 · 已发生成本','按领取状态分组的生成成本占比；金额万元');
  const uw=width('unitEconomics'),items=[{name:'平台分摊生成成本',value:BASE.lower,color:C.navy},{name:'平台贡献余额',value:.47-BASE.lower,color:C.lavender},{name:'剪辑手贡献余额',value:BASE.upper-.47,color:C.teal}],left=12,pw=uw-24;let unit='';
  let cum=0;items.forEach(s=>{unit+=rect(left+cum/BASE.upper*pw,34,s.value/BASE.upper*pw,31,s.color,`${s.name}：${fmt(s.value,6)} 元 / 条`,1);cum+=s.value;});
  [0,.2,.4,BASE.upper].forEach(v=>unit+=txt(left+v/BASE.upper*pw,88,fmt(v,4),9,C.muted,v===0?'start':v===BASE.upper?'end':'middle'));
  items.forEach((s,i)=>{const y=124+i*39;unit+=rect(left,y-8,9,9,s.color)+txt(left+19,y,s.name,11,C.ink)+txt(uw-12,y,fmt(s.value,4)+' 元',14,s.color,'end',550);});
  unit+=txt(left,251,'剪辑手佣金收入 '+fmt(BASE.upper,4)+' 元 / 领取视频',10,C.muted);svg('unitEconomics',270,unit,'每条领取视频的剪辑佣金分解：生成成本、平台贡献、剪辑手贡献；元 / 条');
  hbars('oneYuan',[{name:'当前剪辑佣金',value:BASE.upper,color:C.teal},{name:'拿全部佣金',value:BASE.total/F.received_videos,color:C.lavender},{name:'采购价格',value:1,color:C.gold}],{max:1.1,valueFmt:v=>fmt(v,4)+' 元',reference:1,title:'一元售价与每条领取视频佣金的对比；单位元 / 条',right:100,left:96,height:250});
  const paths=[['领取→动销率',pct(F.selling_videos_deduplicated/F.received_videos,2),pct((F.selling_videos_deduplicated/F.received_videos)/BASE.upper,2)],['GMV 确收率','21.00%',pct(.21/BASE.upper,2)],['单条动销 GMV',fmt(F.paid_GMV_CNY/F.selling_videos_deduplicated,2)+' 元',fmt((F.paid_GMV_CNY/F.selling_videos_deduplicated)/BASE.upper,2)+' 元'],['有效佣金率','8.00%',pct(.08/BASE.upper,2)]];
  const bw=width('breakEvenPaths');let path='';paths.forEach((r,i)=>{const y=14+i*56;path+=txt(8,y+11,r[0],11,C.ink)+txt(bw-8,y+11,r[1]+' → '+r[2],10,C.muted,'end');path+=rect(8,y+25,bw-16,9,C.track)+rect(8,y+25,(bw-16)*BASE.upper,9,[C.blue,C.mint,C.lavender,C.gold][i]);});path+=txt(8,251,'当前约为保本所需水平的 53.94%；各路径独立测算',10,C.muted);svg('breakEvenPaths',266,path,'一元保本的单因素改善路径：当前与所需水平对比，各按所需水平归一化100%');
}
function renderFinance(){
  const m=financialState();$('priceOut').textContent=fmt(m.price,2)+' 元 / 条';$('confirmationOut').textContent=pct(m.confirmation,1);$('generationCostOut').textContent=fmt(m.cost,3)+' 元 / 条';
  colorStat('platformTotal',m.platform,money(m.platform));colorStat('editorTotal',m.editorBalance,money(m.editorBalance));colorStat('channelTotal',m.channel,money(m.channel));colorStat('jointTotal',m.joint,money(m.joint));
  const good=m.platform>0&&m.editorBalance>0,interval=m.upper>m.lower;
  $('pricingStatus').classList.toggle('bad',!good);
  $('pricingStatus').textContent=good?`当前双方均为正贡献：平台 ${fmt(m.platform/F.received_videos,4)} 元 / 条，剪辑手 ${fmt(m.editorBalance/F.received_videos,4)} 元 / 条；仍需覆盖其他费用。`:interval?`当前${m.platform<=0?'平台':'剪辑手'}贡献不大于零。双方正贡献需 ${fmt(m.lower,4)} < 售价 < ${fmt(m.upper,4)} 元 / 条。`:`当前剪辑佣金不高于平台生成成本，没有让双方均为正贡献的售价。需改善成本、带货产出或佣金。`;
  renderPriceBand('priceBand',m);
  const ps=Array.from({length:31},(_,i)=>.2+i/30),series=[{name:'平台贡献',color:C.navy,values:ps.map(x=>({x,y:x-m.lower}))},{name:'剪辑手贡献',color:C.teal,values:ps.map(x=>({x,y:m.upper-x}))},{name:'双方合计',color:C.lavender,dash:true,values:[{x:.2,y:m.upper-m.lower},{x:1.2,y:m.upper-m.lower}]}];legend('pricingLegend',series);lines('priceLines',series,{xmin:.2,xmax:1.2,marker:m.price,title:'视频售价与每条平台、剪辑手贡献；横轴元 / 条，纵轴贡献元 / 条'});
  const rates=[.15,.18,.21,.25,.30],stress=[{name:'平台贡献',color:C.navy,values:rates.map(r=>financeModel(m.price,r,m.cost).platform/10000)},{name:'剪辑手贡献',color:C.teal,values:rates.map(r=>financeModel(m.price,r,m.cost).editorBalance/10000)}];legend('stressLegend',stress);grouped('confirmationStress',rates.map(r=>pct(r,0)),stress,{unit:'万元 / 90天',title:'确收率压力测试；横轴GMV确收率，纵轴平台和剪辑手贡献（万元 / 90天）'});
  heatmap('priceHeatmap',[.15,.18,.21,.24,.27,.30,.33].map(v=>({v,label:pct(v,0)})),[.35,.4,.45,.47,.49,.55,.65].map(v=>({v,label:fmt(v,2)})),(r,c)=>financeModel(c.v,r.v,m.cost).editorBalance/F.received_videos,{rowLabel:'确收率（%）',colLabel:'售价（元 / 条）',feasible:(r,c)=>{const v=financeModel(c.v,r.v,m.cost);return v.platform>0&&v.editorBalance>0;},tipUnit:'元 / 条'});
}
function resetFinance(){for(const [id,val] of Object.entries({price:.47,confirmation:21,generationCost:.25}))$(id).value=val;renderFinance();}

function snapshot(){return {mode:'finance',reportDate:'2026-11-18',currency:'CNY',financial:{period:'历史90天；具体起止未披露',...financialState()},sources:DATA,notes:['全部余额仅扣所列成本，不代表净利润']};}
function renderAll(){renderStatic();renderFinance();}
function init(){
  $('originalFinance').textContent=DATA.originals['财务模型整理.md'];$('originalJson').textContent=JSON.stringify(DATA.finance,null,2);
  const ids=['price','confirmation','generationCost'];restoreDraft(ids);
  ids.forEach(id=>$(id).addEventListener('input',renderFinance));$('resetFinance').addEventListener('click',resetFinance);
  initReport({renderAll,snapshot,ids,api:{financeModel}});
}
init();
