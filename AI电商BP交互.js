// AI 电商 BP：三方收益模型 + 手绘汇报版的翻页与试算交互。
const SRC = typeof DATA !== 'undefined' ? DATA : JSON.parse(document.getElementById('report-data').textContent);

// 每个活跃用户每月给三方带来的基本收益与广告收益；再按活跃用户数线性放大。
function bpModel(overrides = {}) {
  const F = SRC.finance.inputs, B = SRC.bp.baseline;
  const p = {
    users: B.active_users, videos: B.videos_per_user_month, price: B.video_price,
    cost: F.production_cost_per_success_CNY, basis: B.cost_basis,
    ads: B.ad_impressions_per_day, days: B.ad_active_days, ecpm: B.ecpm,
    shareUser: B.ad_share_user_pct, shareChannel: B.ad_share_channel_pct, ...overrides,
  };
  const commissionTotal = F.paid_GMV_CNY * F.GMV_confirmation_rate * F.commission_rate;
  const commissionPerVideo = commissionTotal / F.received_videos;
  const editorPerVideo = commissionPerVideo * F.editor_commission_share;
  const channelPerVideo = commissionPerVideo * F.channel_commission_share;
  const receiveRate = F.received_videos / F.generated_successfully;
  // allocated：全部成功生成成本摊到被领取的视频；on_demand：只为卖出的视频付成本。
  const costPerVideo = p.basis === 'on_demand' ? p.cost : p.cost / receiveRate;
  const shareCompany = 100 - p.shareUser - p.shareChannel;
  const adPerUser = p.ads * p.days * p.ecpm / 1000;
  const party = (base, ad, extra = {}) => ({ ...extra, base, ad, total: base + ad });
  const perUser = {
    user: party((editorPerVideo - p.price) * p.videos, adPerUser * p.shareUser / 100,
      { commission: editorPerVideo * p.videos, purchase: p.price * p.videos }),
    channel: party(channelPerVideo * p.videos, adPerUser * p.shareChannel / 100),
    company: party((p.price - costPerVideo) * p.videos, adPerUser * shareCompany / 100,
      { sales: p.price * p.videos, cost: costPerVideo * p.videos }),
  };
  const monthly = Object.fromEntries(Object.entries(perUser).map(([key, v]) =>
    [key, { base: v.base * p.users, ad: v.ad * p.users, total: v.total * p.users }]));
  const baseSum = perUser.user.base + perUser.channel.base + perUser.company.base;
  const sales90 = F.received_videos * p.price, cost90 = F.generated_successfully * p.cost;
  return {
    params: p, shareCompany, commissionPerVideo, editorPerVideo, channelPerVideo, receiveRate, costPerVideo,
    priceLower: costPerVideo, priceUpper: editorPerVideo,
    adPerUser, adPool: adPerUser * p.users, perUser, monthly,
    baseSumPerUser: baseSum, baseSum: baseSum * p.users,
    history: {
      commission: commissionTotal,
      user: commissionTotal * F.editor_commission_share - sales90,
      channel: commissionTotal * F.channel_commission_share,
      company: sales90 - cost90,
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
  const people = n => n >= 10000 ? (n / 10000).toLocaleString('zh-CN') + ' 万' : n.toLocaleString('zh-CN');
  const B = SRC.bp.baseline;
  const defaults = () => ({
    users: B.active_users, videos: B.videos_per_user_month, price: B.video_price,
    cost: SRC.finance.inputs.production_cost_per_success_CNY, basis: B.cost_basis,
    ads: B.ad_impressions_per_day, ecpm: B.ecpm, shareUser: B.ad_share_user_pct, shareChannel: B.ad_share_channel_pct,
  });
  let state = defaults();

  /* 规模表：始终按基准假设计算 */
  $('scaleTable').tBodies[0].innerHTML = SRC.bp.scale_levels.map(users => {
    const m = bpModel({ users });
    return `<tr${users === B.active_users ? ' class="cur"' : ''}><td>${people(users)}</td><td>${wan(m.monthly.user.total)}</td><td>${wan(m.monthly.channel.total)}</td><td>${wan(m.monthly.company.total)}</td><td class="ad">${wan(m.adPool)}</td></tr>`;
  }).join('');

  /* 收益试算 */
  $('cUsers').innerHTML = SRC.bp.scale_levels.map(n => `<button type="button" data-v="${n}">${people(n)}</button>`).join('');
  const sliders = { iVideos: 'videos', iPrice: 'price', iCost: 'cost', iAds: 'ads', iEcpm: 'ecpm', iShareUser: 'shareUser', iShareChannel: 'shareChannel' };
  const out = (id, value, unit) => { $(id).innerHTML = `${value}<small>${unit}</small>`; };
  function render() {
    const m = bpModel(state);
    for (const [id, key] of Object.entries(sliders)) $(id).value = state[key];
    document.querySelectorAll('#cUsers button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === state.users)));
    document.querySelectorAll('#cBasis button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.basis)));
    $('oUsers').textContent = people(state.users);
    out('oVideos', state.videos, '条'); out('oPrice', num(state.price), '元 / 条'); out('oCost', num(state.cost), '元 / 条');
    out('oAds', state.ads, '次'); out('oEcpm', state.ecpm, '元'); out('oShareUser', state.shareUser, '%'); out('oShareChannel', state.shareChannel, '%');
    $('oShareCompany').textContent = `广告公司自留 ${m.shareCompany}%（分成比例均为示例，未约定）`;
    const max = Math.max(1e-9, ...Object.values(m.monthly).map(v => Math.max(0, v.base) + v.ad));
    const rows = { User: ['user', '每人每月'], Channel: ['channel', '每个用户每月'], Company: ['company', '每个用户每月'] };
    for (const [suffix, [key, label]] of Object.entries(rows)) {
      const v = m.monthly[key];
      $('u' + suffix).textContent = `${label} ${num(m.perUser[key].total)} 元`;
      for (const [prefix, field] of [['b', 'base'], ['a', 'ad'], ['t', 'total']]) {
        const el = $(prefix + suffix);
        // 超过 1,000 万元时省略小数，避免卡片里三个数字挤在一起。
        el.textContent = Math.abs(v[field]) >= 1e7 ? num(v[field] / 10000, 0) : wan(v[field]);
        el.classList.toggle('neg', v[field] < 0);
      }
      const [b1, b2] = $('k' + suffix).children;
      b1.style.width = Math.max(0, v.base) / max * 100 + '%';
      b2.style.width = v.ad / max * 100 + '%';
    }
    const lo = m.priceLower, hi = m.priceUpper, price = state.price;
    let range;
    if (lo >= hi) range = `<span class="warn">这组成本下，不存在让用户和广告公司都不亏的售价：广告公司保本要 ${num(lo, 4)} 元 / 条，用户最多只能承受 ${num(hi, 4)} 元 / 条。</span>`;
    else if (price < lo) range = `用户和广告公司都不亏的售价是 ${num(lo, 4)}–${num(hi, 4)} 元 / 条，<span class="warn">当前 ${num(price)} 元低于下限，广告公司卖视频每条亏 ${num(lo - price, 4)} 元。</span>`;
    else if (price > hi) range = `用户和广告公司都不亏的售价是 ${num(lo, 4)}–${num(hi, 4)} 元 / 条，<span class="warn">当前 ${num(price)} 元高于上限，用户每条亏 ${num(price - hi, 4)} 元。</span>`;
    else range = `用户和广告公司都不亏的售价是 ${num(lo, 4)}–${num(hi, 4)} 元 / 条，当前 ${num(price)} 元在区间内。`;
    $('verdict').innerHTML = `<b>售价区间：</b>${range}<b>广告池：</b>${wan(m.adPool)} 万元 / 月；三方基本收益合计 ${wan(m.baseSum)} 万元 / 月。`;
  }
  for (const [id, key] of Object.entries(sliders)) $(id).addEventListener('input', e => {
    state[key] = e.target.valueAsNumber;
    // 两方分成合计不超过 100%，其余归广告公司。
    if (key === 'shareUser') state.shareChannel = Math.min(state.shareChannel, 100 - state.shareUser);
    if (key === 'shareChannel') state.shareUser = Math.min(state.shareUser, 100 - state.shareChannel);
    render();
  });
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
