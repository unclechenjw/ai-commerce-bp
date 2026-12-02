// 手绘汇报版（deck 版式）共用交互：翻页、圆点导航、入场动画、分步出现、重播与打印。
// 构建时接在各汇报页自己的「…交互.js」后面。
// 每一屏进入视口时加 .on 并派发 deck:on；分步页（data-now）再加 .now 并派发 deck:now；离开视口时派发 deck:off。
if (typeof document !== 'undefined' && document.querySelector('.scr')) (() => {
  const S = [...document.querySelectorAll('.scr')];
  const timers = new Map();
  const dots = document.getElementById('dots'), pg = document.getElementById('pg');
  const emit = (s, name) => s.dispatchEvent(new CustomEvent(name, { bubbles: true }));
  S.forEach(s => { const a = document.createElement('a'); a.href = '#' + s.id; a.dataset.t = s.dataset.t || ''; a.setAttribute('aria-label', s.dataset.t || s.id); dots.appendChild(a); });
  const D = [...dots.children];
  const topOffset = () => { const bar = document.querySelector('.topbar'); return bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0; };
  function goNow(s) { if (!s.classList.contains('on') || s.classList.contains('now')) return; clearTimeout(timers.get(s)); s.classList.add('now'); emit(s, 'deck:now'); }
  function activate(s) { if (s.classList.contains('on')) return; s.classList.add('on'); emit(s, 'deck:on'); if (s.dataset.now) timers.set(s, setTimeout(() => goNow(s), +s.dataset.now)); }
  function deactivate(s) { if (s.classList.contains('on')) emit(s, 'deck:off'); s.classList.remove('on', 'now'); clearTimeout(timers.get(s)); }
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
  document.getElementById('printBtn').addEventListener('click', () => window.print());
  // 窄屏时 tab 栏横向滚动，把当前 tab 滚到可见位置。
  const tabs = document.querySelector('.mode-switch'), current = tabs?.querySelector('[aria-current]');
  if (current && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = current.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2;
  document.documentElement.dataset.reportReady = 'true';
})();
