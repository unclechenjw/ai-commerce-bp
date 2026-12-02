// AI 电商 BP：三方收益模型 + 手绘汇报版的翻页与试算交互。
const SRC = typeof DATA !== 'undefined' ? DATA : JSON.parse(document.getElementById('report-data').textContent);

// 每个活跃用户每月给三方带来的收入；再按活跃用户数线性放大。
// 用户不买视频，只拿商品佣金；广告公司拿商品佣金、服务费和全部广告收益，并单独承担视频生成成本。
function bpModel(overrides = {}) {
  const F = SRC.finance.inputs, B = SRC.bp.baseline;
  const p = {
    users: B.active_users, videos: B.videos_per_user_month,
    shareUser: B.commission_share_user_pct, feePct: B.service_fee_pct,
    cost: F.production_cost_per_success_CNY, basis: B.cost_basis,
    ads: B.ad_impressions_per_day, days: B.ad_active_days, ecpm: B.ecpm, ...overrides,
  };
  // 用户之外的商品佣金由渠道商公司与广告公司平分（基准 70% / 15% / 15%）。
  const shareSide = (100 - p.shareUser) / 2;
  const confirmedTotal = F.paid_GMV_CNY * F.GMV_confirmation_rate;
  const commissionTotal = confirmedTotal * F.commission_rate;
  const confirmedPerVideo = confirmedTotal / F.received_videos;
  const commissionPerVideo = commissionTotal / F.received_videos;
  const receiveRate = F.received_videos / F.generated_successfully;
  // allocated：全部成功生成成本摊到被领取的视频；on_demand：只为被领取的视频付成本。
  const costPerVideo = p.basis === 'on_demand' ? p.cost : p.cost / receiveRate;
  const adUnit = p.ads * p.days / 1000;
  const adPerUser = adUnit * p.ecpm;
  const userCommission = commissionPerVideo * p.shareUser / 100 * p.videos;
  const sideCommission = commissionPerVideo * shareSide / 100 * p.videos;
  // 服务费按确收 GMV 计，另行收取，不从用户和渠道商公司的佣金里扣。
  const fee = confirmedPerVideo * p.videos * p.feePct / 100;
  const cost = costPerVideo * p.videos;
  const income = sideCommission + fee + adPerUser;
  const perUser = {
    user: { commission: userCommission, total: userCommission },
    channel: { commission: sideCommission, total: sideCommission },
    company: { commission: sideCommission, fee, ad: adPerUser, income, cost, net: income - cost },
  };
  const monthly = Object.fromEntries(Object.entries(perUser).map(([key, values]) =>
    [key, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * p.users]))]));
  const incomeSumPerUser = userCommission + sideCommission + income;
  return {
    params: p, shareSide, confirmedPerVideo, commissionPerVideo, receiveRate, costPerVideo,
    confirmedPerUser: confirmedPerVideo * p.videos, commissionPerUser: commissionPerVideo * p.videos,
    adPerUser, perUser, monthly, incomeSumPerUser, incomeSum: incomeSumPerUser * p.users,
    // 其他条件不变时，广告公司覆盖生成成本所需的 eCPM；小于等于 0 表示不靠广告也能覆盖。
    breakevenEcpm: (cost - sideCommission - fee) / adUnit,
    history: {
      commission: commissionTotal,
      user: commissionTotal * p.shareUser / 100,
      side: commissionTotal * shareSide / 100,
      fee: confirmedTotal * p.feePct / 100,
      accounts: F.receiving_accounts,
      videosPerAccountMonth: F.received_videos / F.receiving_accounts / (F.period_days / 30),
    },
  };
}

/* ---- 以下为页面交互，仅在浏览器中执行 ---- */
if (typeof document !== 'undefined' && document.querySelector('.scr')) {
  const $ = id => document.getElementById(id);
  const num = (v, d = 2) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const wan = v => num(v / 10000);
  // 超过 1,000 万元时省略小数，避免卡片里几个数字挤在一起。
  const card = v => Math.abs(v) >= 1e7 ? num(v / 10000, 0) : wan(v);
  const people = n => n >= 10000 ? (n / 10000).toLocaleString('zh-CN') + ' 万' : n.toLocaleString('zh-CN');
  const B = SRC.bp.baseline;
  const defaults = () => ({
    users: B.active_users, videos: B.videos_per_user_month, shareUser: B.commission_share_user_pct, feePct: B.service_fee_pct,
    cost: SRC.finance.inputs.production_cost_per_success_CNY, basis: B.cost_basis, ads: B.ad_impressions_per_day, ecpm: B.ecpm,
  });
  let state = defaults();

  /* 规模表：始终按基准假设计算 */
  $('scaleTable').tBodies[0].innerHTML = SRC.bp.scale_levels.map(users => {
    const m = bpModel({ users }).monthly;
    return `<tr${users === B.active_users ? ' class="cur"' : ''}><td>${people(users)}</td><td>${wan(m.user.total)}</td><td>${wan(m.channel.total)}</td><td>${wan(m.company.income)}</td><td class="ad">${wan(m.company.ad)}</td><td class="net${m.company.net < 0 ? ' neg' : ''}">${wan(m.company.net)}</td></tr>`;
  }).join('');

  /* 收益试算 */
  $('cUsers').innerHTML = SRC.bp.scale_levels.map(n => `<button type="button" data-v="${n}">${people(n)}</button>`).join('');
  const sliders = { iVideos: 'videos', iShareUser: 'shareUser', iFee: 'feePct', iAds: 'ads', iEcpm: 'ecpm', iCost: 'cost' };
  const out = (id, value, unit) => { $(id).innerHTML = `${value}<small>${unit}</small>`; };
  const put = (id, value) => { const el = $(id); el.textContent = card(value); el.classList.toggle('neg', value < 0); };
  function render() {
    const m = bpModel(state), u = m.perUser, v = m.monthly;
    for (const [id, key] of Object.entries(sliders)) $(id).value = state[key];
    document.querySelectorAll('#cUsers button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === state.users)));
    document.querySelectorAll('#cBasis button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.basis)));
    $('oUsers').textContent = people(state.users);
    out('oVideos', state.videos, '条'); out('oShareUser', state.shareUser, '%'); out('oFee', num(state.feePct, 1), '%');
    out('oAds', state.ads, '次'); out('oEcpm', state.ecpm, '元'); out('oCost', num(state.cost), '元 / 条');
    $('oShareSide').textContent = `渠道商公司、广告公司各拿 ${num(m.shareSide, 1).replace(/\.0$/, '')}%`;
    $('uUser').textContent = `每人每月 ${num(u.user.total)} 元`;
    $('uChannel').textContent = `每个用户每月 ${num(u.channel.total)} 元`;
    $('uCompany').textContent = `每个用户每月收入 ${num(u.company.income)} 元`;
    put('cUser', v.user.commission); put('tUser', v.user.total);
    put('cChannel', v.channel.commission); put('tChannel', v.channel.total);
    put('cCompany', v.company.commission); put('fCompany', v.company.fee); put('aCompany', v.company.ad); put('tCompany', v.company.income);
    $('xCompany').textContent = card(-v.company.cost); put('nCompany', v.company.net);
    const max = Math.max(1e-9, v.user.total, v.channel.total, v.company.income);
    $('kUser').children[0].style.width = v.user.total / max * 100 + '%';
    $('kChannel').children[0].style.width = v.channel.total / max * 100 + '%';
    $('kCompany').children[0].style.width = (v.company.commission + v.company.fee) / max * 100 + '%';
    $('kCompany').children[1].style.width = v.company.ad / max * 100 + '%';
    const need = m.breakevenEcpm;
    const line = u.company.net >= 0
      ? (need > 0 ? `三项收入已能覆盖生成成本；其他条件不变，eCPM 不低于 ${num(need, 1)} 元即可。` : '不算广告，佣金和服务费也已覆盖生成成本。')
      : `<span class="warn">每个用户每月还差 ${num(-u.company.net)} 元；其他条件不变，eCPM 要到 ${num(need, 1)} 元才能打平。</span>`;
    $('verdict').innerHTML = `<b>公司的账：</b>三项收入 ${wan(v.company.income)} 万元 / 月，生成成本 ${wan(v.company.cost)} 万元 / 月，扣成本后 ${wan(v.company.net)} 万元 / 月。<b>打平条件：</b>${line}<b>三方收入合计：</b>${wan(m.incomeSum)} 万元 / 月。`;
  }
  for (const [id, key] of Object.entries(sliders)) $(id).addEventListener('input', e => { state[key] = e.target.valueAsNumber; render(); });
  $('cUsers').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.users = +b.dataset.v; render(); } });
  $('cBasis').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.basis = b.dataset.v; render(); } });
  $('resetBp').addEventListener('click', () => { state = defaults(); render(); });
  render();

  /* 翻页、圆点导航与入场动画 */
  const S = [...document.querySelectorAll('.scr')];
  const timers = new Map();
  const dots = $('dots'), pg = $('pg');
  S.forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.dataset.t = s.dataset.t || ''; a.setAttribute('aria-label', s.dataset.t || s.id); dots.appendChild(a); });
  const D = [...dots.children];
  const topOffset = () => { const bar = document.querySelector('.topbar'); return bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0; };
  function goNow(s) { if (!s.classList.contains('on') || s.classList.contains('now')) return; clearTimeout(timers.get(s)); s.classList.add('now'); }
  function activate(s) { if (s.classList.contains('on')) return; s.classList.add('on'); if (s.dataset.now) timers.set(s, setTimeout(() => goNow(s), +s.dataset.now)); }
  function deactivate(s) { s.classList.remove('on', 'now'); clearTimeout(timers.get(s)); }
  function replay(s) { deactivate(s); void s.offsetWidth; activate(s); }
  function setCur(i) { D.forEach((d, j) => d.classList.toggle('cur', j === i)); pg.textContent = (i + 1) + ' / ' + S.length; }
  function check() {
    const vh = window.innerHeight || document.documentElement.clientHeight, top = topOffset();
    let best = -1, bv = 0;
    S.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const vis = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, top));
      if (vis >= Math.min(r.height * .45, (vh - top) * .55)) { activate(s); if (vis > bv) { bv = vis; best = i; } }
      else if (vis <= 0) deactivate(s);
    });
    if (best >= 0) setCur(best);
  }
  let tick = 0;
  const onScroll = () => { if (!tick) { tick = 1; requestAnimationFrame(() => { tick = 0; check(); }); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  check(); window.addEventListener('load', check); setTimeout(check, 300);
  const idx = () => { const top = topOffset(); let b = 0, bd = 1e9; S.forEach((s, i) => { const d = Math.abs(s.getBoundingClientRect().top - top); if (d < bd) { bd = d; b = i; } }); return b; };
  const go = i => S[Math.max(0, Math.min(S.length - 1, i))].scrollIntoView({ behavior: 'smooth' });
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const field = e.target.closest('input,select,textarea'), control = e.target.closest('button,a');
    if (field || (control && [' ', 'Enter'].includes(e.key))) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault(); const i = idx(), s = S[i];
      if (s.dataset.now && s.classList.contains('on') && !s.classList.contains('now')) { goNow(s); return; }
      go(i + 1);
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(idx() - 1); }
    else if (e.key === 'Home') { e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(S.length - 1); }
    else if (e.key === 'r' || e.key === 'R') replay(S[idx()]);
  });
  document.querySelectorAll('.side.new').forEach(p => p.addEventListener('click', () => goNow(p.closest('.scr'))));
  document.querySelectorAll('.replay').forEach(b => b.addEventListener('click', () => replay(b.closest('.scr'))));
  $('printBtn').addEventListener('click', () => window.print());
  // 窄屏时 tab 栏横向滚动，把当前 tab 滚到可见位置。
  const tabs = document.querySelector('.mode-switch'), current = tabs?.querySelector('[aria-current]');
  if (current && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = current.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2;
  window.report = { model: bpModel, source: SRC, get state() { return { ...state }; } };
  document.documentElement.dataset.reportReady = 'true';
}
