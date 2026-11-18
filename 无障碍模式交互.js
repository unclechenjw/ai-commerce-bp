const ids=['adRevenue','sharePercent'];

function calculateShare(revenue,percent){
  if(!Number.isFinite(revenue)||!Number.isFinite(percent)||revenue<0||percent<0||percent>100)return null;
  const share=Math.round((revenue*percent/100+Number.EPSILON)*100)/100;
  return {revenue,percent,share};
}

function shareState(){
  const revenue=$('adRevenue'),percent=$('sharePercent');
  if(revenue.value===''||percent.value===''||!revenue.validity.valid||!percent.validity.valid)return null;
  return calculateShare(revenue.valueAsNumber,percent.valueAsNumber);
}

function renderAll(){
  const result=shareState();
  $('shareResult').textContent=result?fmt(result.share,2)+' 元':'待填写';
  $('shareFormula').textContent=result?`${fmt(result.revenue,2)} 元 × ${fmt(result.percent,2)}% = ${fmt(result.share,2)} 元`:'广告收入 × 你的分成比例';
  const invalid=ids.some(id=>$(id).validity.badInput||($(id).value!==''&&!$(id).validity.valid));
  $('shareStatus').classList.toggle('bad',invalid);
  $('shareStatus').textContent=invalid?'广告收入须为非负金额，分成比例须在 0%–100% 之间，最多填写两位小数。':result?'按本次填写的广告收入和分成比例计算，以元为单位保留两位小数。':'填写同一结算周期的广告收入和约定比例后，即可查看你的分成金额。';
}

function snapshot(){
  return {
    mode:'accessible',reportDate:'2026-11-18',currency:'CNY',
    revenueSource:DATA.sharing.revenue_source,
    settlementBasis:DATA.sharing.settlement_basis,
    settlementPeriod:$('settlementPeriod').value.trim()||null,
    advertising:shareState(),
    status:shareState()?'已填写':'待填写'
  };
}

function init(){
  $('originalMode').textContent=DATA.originals['方案整理.md'];
  ids.forEach(id=>$(id).addEventListener('input',renderAll));
  $('resetShare').addEventListener('click',()=>{[...ids,'settlementPeriod'].forEach(id=>$(id).value='');renderAll();});
  initReport({renderAll,snapshot,ids,api:{calculateShare},persistDraft:false});
}
init();
