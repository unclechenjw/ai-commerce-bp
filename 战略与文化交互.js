// 战略与文化：增长路径的换算 + 手绘汇报版里的示意图（节点网络、增长阶梯、扩散与裂变）。
const SRC = typeof DATA !== 'undefined' ? DATA : JSON.parse(document.getElementById('report-data').textContent);

// 增长路径：现在的活跃占比、相邻两步的放大倍数，以及按「每个节点带动多少人」折算的节点数（示例假设）。
function growthModel(usersPerNode = SRC.growth.node_example.users_per_node) {
  const G = SRC.growth, [now, next, far] = G.stages;
  return {
    activeShare: G.current.active / G.current.ids,
    idsPerActive: G.current.ids / G.current.active,
    multiples: [[next.low / now.high, next.high / now.high], [far.low / next.low, far.high / next.high]],
    nodes: [next, far].map(stage => [Math.ceil(stage.low / usersPerNode), Math.ceil(stage.high / usersPerNode)]),
  };
}

/* ---- 以下为页面交互，仅在浏览器中执行 ---- */
if (typeof document !== 'undefined' && document.querySelector('.scr')) {
  const $ = id => document.getElementById(id);
  const G = SRC.growth;
  const plain = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
  const wan = n => (n / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 1, useGrouping: false });
  // 区间写法：两端都过万时用「万」，否则写完整数字。
  const span = (low, high, unit = '') => low === high ? (low >= 10000 ? `${wan(low)} 万${unit}` : plain(low) + unit)
    : low >= 10000 ? `${wan(low)}～${wan(high)} 万${unit}` : `${plain(low)}～${plain(high)}${unit}`;

  /* 增长阶梯：纵轴为对数刻度（1 千 ～ 1 亿），每格 10 倍 */
  const AXIS = [3, 8];
  const pos = value => (Math.log10(value) - AXIS[0]) / (AXIS[1] - AXIS[0]) * 100;
  const colors = ['#cfe0ff', '#9fc2f7', '#6fa1ea'];
  const base = growthModel();
  const ticks = [1e4, 1e5, 1e6, 1e7, 1e8].map(v => `<span style="bottom:${pos(v)}%"><em>${v >= 1e8 ? '1 亿' : wan(v) + ' 万'}</em></span>`).join('');
  const cols = G.stages.map((stage, i) => {
    const hi = pos(stage.high), d = .9 + i * .5;
    const ghost = i === 0 ? `<div class="lg-ghost" style="--gh:${pos(G.current.ids)}%;--d:${d + .5}s"><em>${wan(G.current.ids)} 万 ID</em></div>` : '';
    const range = stage.high > stage.low ? '<i class="rng"></i>' : '';
    return `<div class="lg-col">${ghost}<div class="lg-stack" style="--hi:${hi}%;--d:${d}s;--bc:${colors[i]}">${range}<i class="sol" style="height:${pos(stage.low) / hi * 100}%"></i></div><b class="lg-v" style="--hi:${hi}%;--d:${d + .6}s">${span(stage.low, stage.high)}</b></div>`;
  }).join('');
  const chips = base.multiples.map(([low, high], i) => {
    const bottom = (pos(G.stages[i].high) + pos(G.stages[i + 1].high)) / 2;
    const times = low === high ? plain(Math.round(low)) : `${plain(Math.round(low))}～${plain(Math.round(high))}`;
    return `<span class="lg-m" style="left:${(i + 1) / 3 * 100}%;bottom:${bottom}%;--d:${1.7 + i * .5}s">×${times} ↗</span>`;
  }).join('');
  $('ladder').innerHTML = `<div class="lg-plot"><div class="lg-grid">${ticks}</div><div class="lg-ax">纵轴是人数，对数刻度：每格相差 10 倍</div><div class="lg-cols">${cols}</div>${chips}</div>` +
    `<div class="lg-x">${G.stages.map(stage => `<div><b>${stage.label}</b><small>${stage.unit}</small></div>`).join('')}</div>`;

  /* 节点试算 */
  const slider = $('iNode');
  Object.assign(slider, { min: G.node_example.min, max: G.node_example.max, step: G.node_example.step, value: G.node_example.users_per_node });
  function renderNodes() {
    const per = slider.valueAsNumber, [next, far] = growthModel(per).nodes;
    $('oNode').innerHTML = `${per}<small>人</small>`;
    $('nNext').textContent = span(...next);
    $('nFar').textContent = span(...far);
  }
  slider.addEventListener('input', renderNodes);
  renderNodes();

  /* 现在：16 个圆点依次出现 */
  document.querySelectorAll('.pgrid i').forEach((dot, i) => dot.style.setProperty('--i', i));

  /* 农村包围城市：节点网络示意图 */
  (() => {
    const cx = 320, cy = 175, RX = 240, RY = 112, CITY = 50, N = 9, f = v => v.toFixed(1);
    const parts = ['<defs><marker id="netArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M1 1l7 4-7 4" fill="none" stroke="#ec5a43" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>'];
    const hubs = Array.from({ length: N }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return { a, x: cx + RX * Math.cos(a), y: cy + RY * Math.sin(a), kind: i % 2 }; });
    parts.push(`<text class="a-fade" style="--d:.4s" x="22" y="34" font-size="22" fill="#5b5850">农村</text><text class="a-fade" style="--d:.4s" x="574" y="336" font-size="22" fill="#5b5850">农村</text>`);
    parts.push(`<circle class="a-fade" style="--d:.3s" cx="${cx}" cy="${cy}" r="${CITY}" fill="#f3f1eb" stroke="#1f1f1f" stroke-width="2.6" stroke-dasharray="7 7"/><text class="a-fade" style="--d:.6s" x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="26">城市</text>`);
    const ring = hubs.map((h, i) => `${i ? 'L' : 'M'}${f(h.x)} ${f(h.y)}`).join('') + 'Z';
    parts.push(`<path class="a-draw" style="--d:2.6s;--len:1300;--dur:1.3s" d="${ring}" fill="none" stroke="#9fc2f7" stroke-width="2.4" stroke-linejoin="round"/>`);
    hubs.forEach((h, i) => {
      for (let k = 0; k < 5; k++) {
        const angle = h.a + (k - 2) * .5, r = 36 + (k % 2) * 10, x = h.x + r * Math.cos(angle), y = h.y + r * Math.sin(angle), d = 1.5 + i * .09 + k * .04;
        parts.push(`<path class="a-draw" style="--d:${f(d)}s;--len:50;--dur:.4s" d="M${f(h.x)} ${f(h.y)}L${f(x)} ${f(y)}" stroke="#8a867c" stroke-width="1.8"/><circle class="a-pop" style="--d:${f(d + .25)}s" cx="${f(x)}" cy="${f(y)}" r="5" fill="#fff" stroke="#1f1f1f" stroke-width="1.8"/>`);
      }
      // 从节点指向城市的箭头：织成网以后再向中间推进。
      const dx = cx - h.x, dy = cy - h.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      parts.push(`<g class="a-fade" style="--d:${f(3.4 + i * .05)}s"><path class="flow" d="M${f(h.x + ux * 24)} ${f(h.y + uy * 24)}L${f(cx - ux * (CITY + 12))} ${f(cy - uy * (CITY + 12))}" stroke="#ec5a43" stroke-width="2.4" stroke-linecap="round" marker-end="url(#netArrow)"/></g>`);
    });
    hubs.forEach((h, i) => parts.push(`<g class="a-pop" style="--d:${f(.7 + i * .09)}s"><circle cx="${f(h.x)}" cy="${f(h.y)}" r="15" fill="${h.kind ? '#cdeed8' : '#cfe0ff'}" stroke="#1f1f1f" stroke-width="2.6"/><text x="${f(h.x)}" y="${f(h.y + 5.5)}" text-anchor="middle" font-size="15">${h.kind ? '组' : '网'}</text></g>`));
    $('netViz').innerHTML = parts.join('');
  })();

  /* 团队 diffusion · 对内：从几个「种子」一圈圈点亮 */
  (() => {
    const COLS = 14, ROWS = 4, seeds = [[2, 1], [8, 2], [12, 0]];
    let html = '';
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const dist = Math.min(...seeds.map(([c, r]) => Math.hypot(c - col, r - row)));
      html += dist === 0 ? '<i class="seed"></i>' : `<i style="--d:${(.9 + dist * .32).toFixed(2)}s"></i>`;
    }
    $('peopleGrid').innerHTML = html;
  })();

  /* 团队 diffusion · 对外：每个员工带出节点，节点再裂变 */
  (() => {
    const parts = [], line = (x1, y1, x2, y2, d) => `<path class="n-draw" style="--d:${d.toFixed(2)}s;--len:80;--dur:.45s" d="M${x1} ${y1}L${x2} ${y2}" stroke="#8a867c" stroke-width="2" fill="none"/>`;
    const dot = (x, y, r, fill, d) => `<circle class="n-pop" style="--d:${d.toFixed(2)}s" cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#1f1f1f" stroke-width="2.2"/>`;
    const nodes = [];
    [65, 195, 325, 455].forEach((x, i) => {
      const d = .1 + i * .08;
      nodes.push(dot(x, 22, 12, '#3daf6c', d));
      [-33, 33].forEach((dx, j) => {
        const x1 = x + dx, d1 = .6 + i * .08 + j * .05;
        parts.push(line(x, 22, x1, 84, d1));
        nodes.push(dot(x1, 84, 9, '#f39a2c', d1 + .3));
        [-16, 16].forEach((dx2, k) => {
          const x2 = x1 + dx2, d2 = 1.2 + i * .08 + j * .05 + k * .04;
          parts.push(line(x1, 84, x2, 138, d2), `<path class="n-fade" style="--d:${(d2 + .6).toFixed(2)}s" d="M${x2} 150v20" stroke="#8a867c" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round" fill="none"/>`);
          nodes.push(dot(x2, 138, 6.5, '#cfe0ff', d2 + .3));
        });
      });
    });
    $('treeViz').innerHTML = parts.join('') + nodes.join('');
  })();

  /* 数字滚动：进入这一屏时从 0 数到目标值；打印前直接显示终值 */
  const counters = [...document.querySelectorAll('.cnt')], running = new Map();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const settle = el => { cancelAnimationFrame(running.get(el)); el.textContent = el.dataset.to; };
  function count(el) {
    if (still.matches) return settle(el);
    cancelAnimationFrame(running.get(el));
    const to = +el.dataset.to, started = performance.now() + 900;
    el.textContent = '0';
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - started) / 900));
      el.textContent = Math.round(to * (1 - (1 - t) ** 3));
      if (t < 1) running.set(el, requestAnimationFrame(step));
    };
    running.set(el, requestAnimationFrame(step));
  }
  document.addEventListener('deck:on', e => counters.filter(el => e.target.contains(el)).forEach(count));
  document.addEventListener('deck:off', e => counters.filter(el => e.target.contains(el)).forEach(settle));
  window.addEventListener('beforeprint', () => counters.forEach(settle));

  window.report = { model: growthModel, source: SRC };
}
