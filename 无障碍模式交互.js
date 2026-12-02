const ADS=DATA.ads;
const modelIds=['adBasis','eligiblePercent','paidPercent','adCap','monthDays','memberDays','memberIntensity','paymentFee','incrementalCost','memberPrice'];
const scenarioFields=[['videos',0,50,1],['ads_per_video',0,10,0.1],['ecpm',0,1000,0.1],['fill',0,100,0.1],['show',0,100,0.1]];
const scenarioIds=ADS.scenarios.flatMap(s=>scenarioFields.map(([field])=>`${s.key}_${field}`));
const ids=[...modelIds,...scenarioIds,'adRevenue','sharePercent'];
function calculateShare(revenue,percent){
 if(!Number.isFinite(revenue)||!Number.isFinite(percent)||revenue<0||percent<0||percent>100)return null;
 return {revenue,percent,share:Math.round((revenue*percent/100+Number.EPSILON)*100)/100};
}
function shareState(){
 const a=$('adRevenue'),b=$('sharePercent');
 return a.value===''||b.value===''||!a.validity.valid||!b.validity.valid?null:calculateShare(a.valueAsNumber,b.valueAsNumber);
}
function readInputs(){
 const values={basis:$('adBasis').value};
 for(const id of modelIds.filter(id=>id!=='adBasis')){const el=$(id);if(el.value===''||!el.validity.valid)return null;values[id]=el.valueAsNumber;}
 values.scenarios=[];
 for(const scenario of ADS.scenarios){const row={...scenario};for(const [field] of scenarioFields){const el=$(`${scenario.key}_${field}`);if(el.value===''||!el.validity.valid)return null;row[field]=el.valueAsNumber/(['fill','show'].includes(field)?100:1);}values.scenarios.push(row);}
 return values;
}
function calculateAds(p){
 const audience=p.eligiblePercent/100*(1-p.paidPercent/100);
 return p.scenarios.map(s=>{
  const opportunities=s.videos*s.ads_per_video;
  const beforeCap=opportunities*(p.basis==='opportunity'?s.fill*s.show:1);
  const impressions=Math.min(beforeCap,p.adCap);
  const daily=impressions*s.ecpm/1000;
  const candidateImpressions=Math.min(beforeCap*p.memberIntensity,p.adCap);
  const lostAds=candidateImpressions*s.ecpm/1000*p.memberDays;
  const breakEven=(lostAds+p.incrementalCost)/(1-p.paymentFee/100);
  return {...s,opportunities,beforeCap,impressions,daily,monthly:daily*p.monthDays,annual:daily*365,arpdau:daily*audience,candidateImpressions,lostAds,breakEven,contribution:p.memberPrice*(1-p.paymentFee/100)-lostAds-p.incrementalCost};
 });
}
function forecastRows(results,p){return ADS.dau_levels.map(dau=>({dau,scenarios:results.map(s=>({name:s.name,daily:dau*s.arpdau,monthly:dau*s.arpdau*p.monthDays,annual:dau*s.arpdau*365}))}));}
function renderReferenceValue(){
 const refs=ADS.reference_estimates;if(!refs)return;
 const creator=refs.creator_revenue,ad=refs.ad_revenue;
 $('creatorPaymentGmv').textContent=fmt(creator.payment_gmv,2)+' 元';
 $('creatorEditorCommission').textContent=fmt(creator.editor_commission,2)+' 元';
 $('creatorChannelCommission').textContent=fmt(creator.channel_commission,2)+' 元';
 $('creatorOrders').textContent=fmt(creator.paid_orders_per_day,3)+' / 天';
 $('creatorCompanyRevenue').textContent=fmt(creator.company_video_revenue,2)+' 元';
 $('creatorValueBasis').textContent=`${creator.videos_per_month} 条视频；${creator.basis}`;
 $('creatorValueFormula').textContent=`支付 GMV ${fmt(creator.payment_gmv,2)} 元 × 确收率 ${fmt(creator.gmv_confirmation_rate*100,0)}% × 商品佣金率 ${fmt(creator.commission_rate*100,0)}% = 总佣金 ${fmt(creator.total_commission,2)} 元；剪辑手 ${fmt(creator.editor_share*100,0)}% = ${fmt(creator.editor_commission,2)} 元，渠道商 ${fmt(creator.channel_share*100,0)}% = ${fmt(creator.channel_commission,2)} 元。30 天约 ${fmt(creator.paid_orders_per_month,2)} 单。`;
 $('adValueDailyImpressions').textContent=fmt(ad.effective_impressions_per_day,0)+' 次';
 $('adValueMonthlyImpressions').textContent=fmt(ad.monthly_impressions,0)+' 次';
 $('adValueEcpm').textContent=fmt(ad.ecpm,0)+' 元';
 $('adValueMonthlyRevenue').textContent=fmt(ad.monthly_revenue,2)+' 元';
 $('adValueRange').textContent=`${fmt(ad.monthly_revenue_low,0)}–${fmt(ad.monthly_revenue_high,0)} 元`;
 $('adValueBasis').textContent=`${ad.basis} 月展示 ${fmt(ad.monthly_impressions,0)} 次`;
 $('adValueFormula').textContent=`月收入 = ${fmt(ad.effective_impressions_per_day,0)} 次/天 × ${fmt(ad.active_days,0)} 天 × ${fmt(ad.ecpm,0)} 元 eCPM ÷ 1,000 = ${fmt(ad.monthly_revenue,2)} 元；首月计划 ${fmt(ad.first_month_impressions,0)} 次，约 ${fmt(ad.first_month_revenue,2)} 元。`;
}
function renderShare(){
 const result=shareState();
 $('shareResult').textContent=result?fmt(result.share,2)+' 元':'待填写';
 $('shareFormula').textContent=result?`${fmt(result.revenue)} 元 × ${fmt(result.percent)}% = ${fmt(result.share)} 元`:'广告收入 × 你的分成比例';
 const invalid=['adRevenue','sharePercent'].some(id=>$(id).validity.badInput||($(id).value!==''&&!$(id).validity.valid));
 $('shareStatus').classList.toggle('bad',invalid);
 $('shareStatus').textContent=invalid?'广告收入须为非负金额，比例须为 0%–100%，最多两位小数。':result?'此处仅为合作分成，非 APP 的利润或会员收入。':'填写双方确认的同一结算周期广告收入与比例后计算。';
}
function renderAll(){
 renderReferenceValue();renderShare();const p=readInputs();
 $('adValidation').classList.toggle('bad',!p);
 $('adValidation').textContent=p?`${p.basis==='observed'?'有效展示口径：不重复扣填充或完播损失。':'潜在机会口径：按填充率 × 展示成功率折算。'} 所有单价与转化参数均可在下表修改。`:'参数有空值或超出范围，当前结果暂停显示；请修正后重算。';
 for(const id of ['adScenarios','forecastTable','membershipTable'])$(id).style.opacity=p?'1':'.3';
 $('downloadForecast').disabled=!p;$('downloadSnapshot').disabled=!p;
 if(!p){$('adScenarios').innerHTML='';$('forecastTable').querySelector('tbody').innerHTML='';$('membershipTable').querySelector('tbody').innerHTML='';$('heroDaily').textContent='待修正参数';$('heroMonthly').textContent='待修正参数';$('forecastBasis').textContent='参数无效，暂停测算。';$('pricingAdvice').textContent='参数修正后显示会员定价建议。';return;}
 const results=calculateAds(p),base=results[1];
 $('heroDaily').innerHTML=`${fmt(base.daily,4)} <small>元 / 天</small>`;
 $('heroMonthly').textContent=fmt(base.monthly,3)+' 元';$('heroMonthDays').textContent=p.monthDays;
 $('adScenarios').innerHTML=results.map(s=>`<article class="scenario-card ${s.key==='base'?'selected':''}"><h3>${s.name}<span class="tag">每位非会员剪辑用户</span></h3><div class="metric">${fmt(s.daily,4)} <small>元 / 天</small></div><p>${fmt(s.impressions,3)} 次有效展示 × ${fmt(s.ecpm,1)} 元 eCPM ÷ 1,000</p><div class="scenario-mini"><div>${p.monthDays} 天连续活跃<b>${fmt(s.monthly,3)} 元</b></div><div>全体 DAU 广告 ARPDAU<b>${fmt(s.arpdau,4)} 元</b></div></div></article>`).join('');
 results.forEach(s=>{$(`${s.key}_effective`).textContent=fmt(s.impressions,3);});
 $('forecastBasis').textContent=`当前口径：${p.basis==='observed'?'有效展示':'潜在机会'}；剪辑参与率 ${fmt(p.eligiblePercent,0)}%；活跃剪辑会员 ${fmt(p.paidPercent,0)}%；每人日上限 ${p.adCap} 次；月 ${p.monthDays} 天 / 年 365 天。仅广告，不含会员。`;
 $('forecastTable').querySelector('tbody').innerHTML=forecastRows(results,p).map(r=>`<tr><th scope="row">${fmt(r.dau,0)}</th>${r.scenarios.map(s=>`<td>${fmt(s.monthly)}</td><td>${fmt(s.annual)}</td>`).join('')}</tr>`).join('');
 $('membershipTable').querySelector('tbody').innerHTML=results.map(s=>`<tr><th scope="row">${s.name}</th><td>${fmt(s.monthly,3)}</td><td>${fmt(s.lostAds,3)}</td><td>${fmt(s.breakEven)}</td><td class="${s.contribution>=0?'positive':'negative'}">${fmt(s.contribution)}</td></tr>`).join('');
 $('pricingAdvice').textContent=`当前参数下，中性会员保本月价约 ${fmt(base.breakEven)} 元，拟定 ${fmt(p.memberPrice)} 元的贡献差额为 ${fmt(base.contribution)} 元；乐观保本月价约 ${fmt(results[2].breakEven)} 元。候选人每月 ${p.memberDays} 天、${p.memberIntensity} 倍使用强度，广告反事实仍受每日 ${p.adCap} 次上限约束。若差额为负，应提高价格、降低额外成本或重新验证参数。`;
}
function snapshot(){const p=readInputs(),results=p?calculateAds(p):null;return {name:'万域 AI 电商',reportDate:ADS.date,currency:'CNY',assumptions:ADS.assumptions,referenceEstimates:ADS.reference_estimates,inputs:p,results,forecast:p?forecastRows(results,p):null,settlementPeriod:$('settlementPeriod').value.trim()||null,partnerShare:shareState(),sources:ADS.sources};}
function csvText(){
 const snap=snapshot(),p=snap.inputs;if(!p)return '';
 const rows=[['万域 AI 电商 · 广告经营预测',ADS.date,'人民币CNY'],['口径',p.basis==='observed'?'已有效展示':'潜在机会折算'],['剪辑参与率(%)',p.eligiblePercent,'活跃会员占比(%)',p.paidPercent,'日上限(次)',p.adCap],['月天数',p.monthDays,'年天数',365],['假设说明',ADS.assumptions],[],['DAU','保守日收入(元)','保守月收入(元)','保守年收入(元)','中性日收入(元)','中性月收入(元)','中性年收入(元)','乐观日收入(元)','乐观月收入(元)','乐观年收入(元)']];
 snap.forecast.forEach(r=>rows.push([r.dau,...r.scenarios.flatMap(s=>[s.daily,s.monthly,s.annual].map(v=>v.toFixed(2)))]));
 rows.push([],['情景','视频/日','广告/视频','eCPM(元)','填充率','展示成功率','有效展示/日','单人日广告价值(元)','单人月广告价值(元)','候选人月广告机会成本(元)','会员保本月价(元)','拟定月价贡献差额(元)']);
 snap.results.forEach(s=>rows.push([s.name,s.videos,s.ads_per_video,s.ecpm,s.fill,s.show,s.impressions,s.daily,s.monthly,s.lostAds,s.breakEven,s.contribution]));
 rows.push([],['同步参考测算','AI视频切片带货剪辑手佣金/月',snap.referenceEstimates.creator_revenue.editor_commission,'渠道商佣金/月',snap.referenceEstimates.creator_revenue.channel_commission,'视频广告收入/月',snap.referenceEstimates.ad_revenue.monthly_revenue],[],['会员剪辑天数',p.memberDays,'候选人强度倍数',p.memberIntensity,'会员费率(%)',p.paymentFee,'新增成本(元)',p.incrementalCost,'月价(元)',p.memberPrice],[],['来源编号','标题','链接']);ADS.sources.forEach(s=>rows.push([s.id,s.title,s.url]));
 return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
}
function buildAssumptions(){
 $('assumptionTable').querySelector('tbody').innerHTML=ADS.scenarios.map(s=>`<tr><th scope="row">${s.name}</th>${scenarioFields.map(([field,min,max,step])=>`<td><input class="model-input" id="${s.key}_${field}" aria-label="${s.name}${({videos:'每日视频数',ads_per_video:'每视频广告数',ecpm:'eCPM元',fill:'填充率百分比',show:'展示成功率百分比'})[field]}" type="number" min="${min}" max="${max}" step="${step}" value="${s[field]*(['fill','show'].includes(field)?100:1)}">${['fill','show'].includes(field)?'%':''}</td>`).join('')}<td id="${s.key}_effective"></td></tr>`).join('');
}
function resetAds(){const d=ADS.defaults;const defaults={adBasis:d.basis,eligiblePercent:d.eligible,paidPercent:d.paid,adCap:d.cap,monthDays:ADS.month_days,memberDays:d.memberDays,memberIntensity:d.memberIntensity,paymentFee:d.fee,incrementalCost:d.incremental,memberPrice:d.price};Object.entries(defaults).forEach(([id,value])=>$(id).value=value);ADS.scenarios.forEach(s=>scenarioFields.forEach(([field])=>$(`${s.key}_${field}`).value=s[field]*(['fill','show'].includes(field)?100:1)));renderAll();}
function init(){
 buildAssumptions();$('originalMode').textContent=DATA.research;
 $('sourceList').innerHTML='<h3>官方参考与使用范围</h3>'+ADS.sources.map(s=>`<p class="source-item"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">[${s.id}] ${esc(s.title)} ↗</a><small>${esc(s.supports)}</small></p>`).join('')+'<p class="caption">外部文档可能更新；公式和回调定义用于计量依据，未提供万域实际价格承诺。本文不引用未确认的行业平均价或剪映会员报价。</p>';
 ids.forEach(id=>$(id).addEventListener('input',renderAll));$('adBasis').addEventListener('change',renderAll);
 $('resetAds').addEventListener('click',resetAds);
 $('resetShare').addEventListener('click',()=>{['adRevenue','sharePercent','settlementPeriod'].forEach(id=>$(id).value='');renderShare();});
 $('downloadForecast').addEventListener('click',()=>download('万域AI电商_广告营收预测.csv',csvText(),'text/csv;charset=utf-8'));
 initReport({renderAll,snapshot,ids,api:{calculateShare,calculateAds,csvText},persistDraft:false});
}
init();
