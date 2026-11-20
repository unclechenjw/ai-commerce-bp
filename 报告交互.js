const DATA = JSON.parse(document.getElementById('report-data').textContent);
// Chart and interface colors share the offline report's theme tokens.
const theme = getComputedStyle(document.body);
const token = name => theme.getPropertyValue('--'+name).trim();
const C = {teal:token('teal'),navy:token('navy'),sage:token('sage'),amber:token('amber'),red:token('red'),ink:token('ink'),muted:token('muted'),line:token('line'),pale:token('teal-light'),mint:token('chart-mint'),blue:token('chart-blue'),lavender:token('chart-lavender'),gold:token('chart-amber'),coral:token('chart-coral'),track:token('chart-track')};
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (v,d=2) => Number(v).toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct = (v,d=2) => fmt(v*100,d)+'%';
const compact = v => Math.abs(v)>=10000 ? fmt(v/10000,Math.abs(v)>=100000?0:1)+'万' : fmt(v,0);
const money = (v,d=2) => fmt(v/10000,d)+'<small>万元</small>';
const colors = [C.blue,C.lavender,C.mint,C.gold,C.coral];
const width = id => Math.max(280,Math.round($(id).getBoundingClientRect().width));
const txt = (x,y,t,size=11,fill=C.muted,anchor='start',weight=400) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(t)}</text>`;
const line = (x1,y1,x2,y2,color=C.line,dash='') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" ${dash?`stroke-dasharray="${dash}"`:''}/>`;
const rect = (x,y,w,h,color,tip='',rx=5) => `<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" rx="${rx}" fill="${color}" ${tip?`data-tip="${esc(tip)}"`:''}/>`;
function svg(id,h,content,title,w=width(id)){
  $(id).innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="${id}-title"><title id="${id}-title">${esc(title)}</title>${content}</svg>`;
}
function legend(target,items){
  const el=typeof target==='string'?$(target):target;
  el.innerHTML=items.map(s=>`<span><i class="swatch" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
}
function nice(v){if(v<=0)return 1;const p=10**Math.floor(Math.log10(v)),n=v/p;return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p;}
function hbars(id,items,{max=null,valueFmt=v=>fmt(v,0),ticks=4,reference=null,title='横向数量比较',left=94,right=105,height=null}={}){
  const w=width(id),h=height||Math.max(210,items.length*48+46),L=left,R=right,T=14,B=32;
  const M=max||nice(Math.max(...items.map(s=>s.value))*1.03),pw=Math.max(40,w-L-R),row=(h-T-B)/items.length;
  let s='';
  for(let i=0;i<=ticks;i++){const x=L+pw*i/ticks;s+=line(x,T,x,h-B);s+=txt(x,h-11,M<2?fmt(M*i/ticks,2):M<20?fmt(M*i/ticks,1):compact(M*i/ticks),9,C.muted,'middle');}
  if(reference!==null){const x=L+reference/M*pw;s+=line(x,T,x,h-B,C.amber,'4 3');}
  items.forEach((r,i)=>{const y=T+row*(i+.5),tip=r.tip||`${r.name}：${valueFmt(r.value)}`;s+=txt(L-12,y+4,r.name,11,C.ink,'end');s+=rect(L,y-10,pw*r.value/M,20,r.color||C.teal,tip);s+=txt(L+pw+10,y+4,valueFmt(r.value),11,C.ink);if(r.detail)s+=txt(L+pw+10,y+18,r.detail,9,C.muted);});
  svg(id,h,s,title);
}
function donut(id,items,center,unit,title){
  const w=width(id),mobile=w<440,h=mobile?330:250,cx=mobile?w/2:w*.29,cy=mobile?105:120,r=72,sw=26,total=items.reduce((s,x)=>s+x.value,0),circ=2*Math.PI*r;
  let s=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.track}" stroke-width="${sw}"/>`,offset=0;
  items.forEach(x=>{const len=x.value/total*circ;s+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${x.color}" stroke-width="${sw}" stroke-dasharray="${len} ${circ-len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" data-tip="${esc(x.name+'：'+fmt(x.value,4)+'；占比 '+pct(x.value/total,1))}"/>`;offset+=len;});
  s+=txt(cx,cy-3,center,25,C.ink,'middle',580)+txt(cx,cy+20,unit,10,C.muted,'middle');
  items.forEach((x,i)=>{const x0=mobile?24:w*.56,y=mobile?218+i*35:70+i*60;s+=rect(x0,y-9,9,9,x.color);s+=txt(x0+18,y,x.name,11,C.ink);s+=txt(mobile?w-24:w-8,y,pct(x.value/total,1),14,x.color,'end',580);s+=txt(x0+18,y+17,x.label||fmt(x.value,2),10,C.muted);});
  svg(id,h,s,title);
}
function grouped(id,categories,series,{unit='',formatter=null,title='多组柱形比较',height=260}={}){
  const w=width(id),h=height,L=47,R=10,T=20,B=42,pw=w-L-R,ph=h-T-B;
  const vals=series.flatMap(s=>s.values),low=Math.min(0,...vals),high=Math.max(0,...vals),step=nice((high-low)/4),ymin=Math.floor(low/step)*step,ymax=Math.ceil(high/step)*step||1,range=ymax-ymin;
  const y=v=>T+(ymax-v)/range*ph;let out='';
  for(let v=ymin;v<=ymax+step*.1;v+=step){const yy=y(v);out+=line(L,yy,w-R,yy,Math.abs(v)<1e-8?C.sage:C.line);out+=txt(L-8,yy+3,formatter?formatter(v):fmt(v,Math.abs(step)<1?2:0),9,C.muted,'end');}
  const group=pw/categories.length,bw=Math.min(28,group*.74/series.length);
  categories.forEach((c,i)=>{const center=L+group*(i+.5);out+=txt(center,h-17,c,10,C.muted,'middle');series.forEach((s,j)=>{const v=s.values[i],x=center+(j-(series.length-1)/2)*bw-bw*.43,yy=Math.min(y(v),y(0));out+=rect(x,yy,bw*.86,Math.max(.7,Math.abs(y(v)-y(0))),s.color,`${c} · ${s.name}\n${fmt(v,3)} ${unit}`);});});
  svg(id,h,out,title);
}
function lines(id,series,{xmin=null,xmax=null,marker=null,xFormat=x=>fmt(x,2),yFormat=y=>fmt(y,2),height=260,title='曲线比较'}={}){
  const w=width(id),h=height,L=48,R=17,T=24,B=42,pw=w-L-R,ph=h-T-B,xs=series.flatMap(s=>s.values.map(v=>v.x)),ys=series.flatMap(s=>s.values.map(v=>v.y));
  const lo=xmin??Math.min(...xs),hi=xmax??Math.max(...xs),ylo=Math.min(0,...ys),yhi=Math.max(0,...ys),step=nice((yhi-ylo)/4),min=Math.floor(ylo/step)*step,max=Math.ceil(yhi/step)*step||1;
  const x=v=>L+(v-lo)/(hi-lo)*pw,y=v=>T+(max-v)/(max-min)*ph;let out='';
  for(let v=min;v<=max+step*.1;v+=step){out+=line(L,y(v),w-R,y(v),Math.abs(v)<1e-8?C.sage:C.line);out+=txt(L-8,y(v)+3,yFormat(v),9,C.muted,'end');}
  for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;out+=txt(x(v),h-17,xFormat(v),10,C.muted,'middle');}
  if(marker!==null&&marker>=lo&&marker<=hi){out+=line(x(marker),T,x(marker),h-B,C.amber,'4 3');out+=txt(Math.max(L+35,Math.min(w-R-35,x(marker))),13,'当前 '+xFormat(marker),9,C.amber,'middle');}
  series.forEach(s=>{out+=`<path d="${s.values.map((v,i)=>`${i?'L':'M'}${x(v.x)},${y(v.y)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.3" ${s.dash?'stroke-dasharray="5 4"':''}/>`;s.values.forEach(v=>out+=`<circle cx="${x(v.x)}" cy="${y(v.y)}" r="${s.values.length>25?2:3}" fill="${s.color}" data-tip="${esc(s.name+'\n横轴 '+xFormat(v.x)+'；纵轴 '+yFormat(v.y))}"/>`);});
  svg(id,h,out,title);
}
function waterfall(id,items,title){
  const w=width(id),h=260,L=48,R=12,T=30,B=46,pw=w-L-R,ph=h-T-B;
  let running=0;const bars=items.map(x=>{const start=x.total?0:running,end=x.total?x.value:running+x.value;if(!x.total)running=end;return {...x,start,end};});
  const low=Math.min(0,...bars.flatMap(x=>[x.start,x.end])),high=Math.max(0,...bars.flatMap(x=>[x.start,x.end])),step=nice((high-low)/4),min=Math.floor(low/step)*step,max=Math.ceil(high/step)*step||1,y=v=>T+(max-v)/(max-min)*ph;
  let out='';for(let v=min;v<=max+step*.1;v+=step){out+=line(L,y(v),w-R,y(v),Math.abs(v)<1e-8?C.sage:C.line)+txt(L-8,y(v)+4,fmt(v,Math.abs(step)<1?1:0),9,C.muted,'end');}
  const group=pw/bars.length,bw=group*.5;
  bars.forEach((b,i)=>{const center=L+group*(i+.5),color=b.color||(b.total?(b.value>=0?C.navy:C.red):b.value>=0?C.teal:C.sage);out+=rect(center-bw/2,Math.min(y(b.start),y(b.end)),bw,Math.max(.8,Math.abs(y(b.start)-y(b.end))),color,`${b.name}：${fmt(b.value,3)} 万元`);out+=txt(center,Math.min(y(b.start),y(b.end))-8,(b.value>0&&!b.total?'+':'')+fmt(b.value,2),11,color,'middle',550)+txt(center,h-18,b.name,10,C.muted,'middle');if(i<bars.length-1)out+=line(center+bw/2,y(b.end),center+group-bw/2,y(b.end),C.sage,'3 3');});
  svg(id,h,out,title);
}
function heatmap(id,rows,cols,cell,{rowLabel,colLabel,format=v=>fmt(v,3),feasible=null,tipUnit=''}={}){
  const all=rows.flatMap(r=>cols.map(c=>cell(r,c))),M=Math.max(.0001,...all.map(Math.abs));let out=`<div class="heat-axis"><span>行：${esc(rowLabel)}</span><span>列：${esc(colLabel)}</span></div><div class="heatmap" role="table" aria-label="${esc(rowLabel+' × '+colLabel)}" style="grid-template-columns:64px repeat(${cols.length},minmax(40px,1fr))"><div class="heat-label"></div>`;
  cols.forEach(c=>out+=`<div class="heat-label" role="columnheader">${esc(c.label)}</div>`);
  rows.forEach(r=>{out+=`<div class="heat-label" role="rowheader">${esc(r.label)}</div>`;cols.forEach(c=>{const v=cell(r,c),rgb=v>=0?'36,133,115':'191,94,113',alpha=.06+Math.abs(v)/M*.18,good=feasible&&feasible(r,c);out+=`<div role="cell" class="heat-cell${good?' feasible':''}" style="background:rgba(${rgb},${alpha});color:${v>=0?C.teal:C.red}" data-tip="${esc(rowLabel+' '+r.label+' / '+colLabel+' '+c.label+'\n'+format(v)+' '+tipUnit+(good?'；双方均为正贡献':''))}">${format(v)}</div>`;});});
  out+='</div>';if(feasible)out+='<div class="heat-key"><i></i> 双方均为正贡献 <span style="margin-left:auto">红：负值 · 绿：正值</span></div>';$(id).innerHTML=out;
}
function number(id,fallback=0){const el=$(id),n=el.valueAsNumber;return Number.isFinite(n)?Math.min(Number(el.max)||Infinity,Math.max(Number(el.min)||0,n)):fallback;}
function colorStat(id,v,html){$(id).innerHTML=html;$(id).classList.toggle('negative',v<0);$(id).classList.toggle('positive',v>=0);}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}

function restoreDraft(ids,state={}){
  try {
    const draft=JSON.parse(sessionStorage.getItem('ai-commerce:'+DATA.mode+':v1'));
    if(!draft)return;
    for(const id of ids){const el=$(id),value=draft.inputs?.[id];if(value===undefined)continue;const before=el.value;el.value=value;if(el.value===''||!el.validity.valid)el.value=before;}
  } catch {/* Storage may be unavailable when opened directly as a local file. */}
}
function initReport({renderAll,snapshot,ids,state={},api,persistDraft=true}){
  const save=()=>{try{sessionStorage.setItem('ai-commerce:'+DATA.mode+':v1',JSON.stringify({inputs:Object.fromEntries(ids.map(id=>[id,$(id).value])),state}));}catch{}};
  if(persistDraft){document.addEventListener('input',save);document.addEventListener('change',save);document.addEventListener('click',e=>{if(e.target.closest('[data-scenario],[data-period],#resetFinance,#resetAds'))save();});window.addEventListener('pagehide',save);}
  $('downloadSnapshot')?.addEventListener('click',()=>download(DATA.name+'_当前模型.json',JSON.stringify(snapshot(),null,2),'application/json;charset=utf-8'));
  $('printBtn').addEventListener('click',()=>window.print());$('backTop').addEventListener('click',()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  const tooltip=$('tooltip');document.addEventListener('pointerover',e=>{const el=e.target.closest('[data-tip]');if(el){tooltip.textContent=el.dataset.tip;tooltip.style.display='block';}});document.addEventListener('pointermove',e=>{if(tooltip.style.display==='block'){const box=tooltip.getBoundingClientRect();tooltip.style.left=Math.max(8,Math.min(window.innerWidth-box.width-12,e.clientX+14))+'px';tooltip.style.top=Math.max(8,Math.min(window.innerHeight-box.height-12,e.clientY+14))+'px';}});document.addEventListener('pointerout',e=>{if(e.target.closest('[data-tip]'))tooltip.style.display='none';});document.addEventListener('scroll',()=>{tooltip.style.display='none';const max=document.documentElement.scrollHeight-window.innerHeight;$('readProgress').style.width=(max?window.scrollY/max*100:0)+'%';},{passive:true});
  const observer=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){document.querySelectorAll('.nav a').forEach(a=>{const active=a.hash==='#'+e.target.id;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});}});},{rootMargin:'-10% 0px -65% 0px',threshold:0});document.querySelectorAll('main>section[id]').forEach(s=>observer.observe(s));
  let timer;window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(renderAll,150);});window.addEventListener('beforeprint',renderAll);window.addEventListener('afterprint',renderAll);
  renderAll();window.report={...api,snapshot,renderAll,source:DATA};document.documentElement.dataset.reportReady='true';
}
