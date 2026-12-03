/* Mind map. Inside each track, a work hangs under the earlier same-track work from its builds_on
   that gives the longest chain. Works without such a predecessor hang directly under their track;
   works with no lineage at all go into a collapsed "无继承关系" group. Cross-track lineage is drawn
   as highlight edges when a work is selected, so every track node shows only its own works. */
(function () {
'use strict';
const RB = window.RB;
if (!RB || !RB.BOARD) return;
const { BOARD, WORKS, byId, kids, TRACKS, TN, esc, trackOf, lineage, tw } = RB;
const TITLE = BOARD.title || '研究看板';

const order = WORKS.slice().sort((a, b) => {
  const ka = (a.date || '9999-99') + '|' + a.id, kb = (b.date || '9999-99') + '|' + b.id;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
});
const idx = {};
order.forEach((w, i) => { idx[w.id] = i; });
const DSC = {};
WORKS.forEach(w => { DSC[w.id] = lineage(w.id, 'down').size; });
const maxD = Math.max(1, ...WORKS.map(w => DSC[w.id]));
const earlier = w => (w.builds_on || []).filter(p => byId[p] && byId[p].track === w.track && idx[p] < idx[w.id]);
const linked = w => (w.builds_on || []).some(p => byId[p]) || (kids[w.id] || []).length > 0;
const CH = {}, PAR = {}, TK = {};
order.forEach(w => { CH[w.id] = 1 + Math.max(0, ...earlier(w).map(p => CH[p])); });
order.forEach(w => {
  const ps = earlier(w).sort((a, b) => CH[b] - CH[a] || DSC[b] - DSC[a] || idx[a] - idx[b]);
  const p = ps.length ? ps[0] : (linked(w) ? '@t:' + w.track : '@i:' + w.track);
  PAR[w.id] = p;
  (TK[p] = TK[p] || []).push(w.id);
});
const SZ = {};
function size(id) {
  if (SZ[id] !== undefined) return SZ[id];
  let s = id[0] === '@' ? 0 : 1;
  (TK[id] || []).forEach(c => { s += size(c); });
  return (SZ[id] = s);
}
TRACKS.forEach(t => {
  const k = '@t:' + t.key, iso = '@i:' + t.key;
  const roots = (TK[k] || []).slice().sort((a, b) => size(b) - size(a) || idx[a] - idx[b]);
  if (TK[iso]) { roots.push(iso); PAR[iso] = k; }
  TK[k] = roots;
  PAR[k] = '@root';
});
TK['@root'] = TRACKS.map(t => '@t:' + t.key).filter(k => TK[k].length);

const M = {
  // small boards open fully expanded, larger ones as an overview of tracks that fits the screen
  open: new Set(), closed: new Set(), level: WORKS.length <= 30 ? 99 : WORKS.length <= 120 ? 2 : 1,
  V: { k: 1, x: 20, y: 20 }, fitted: false, pos: {}, box: { w: 1, h: 1 },
  last: null, ctx: null, view: null, legend: true, moved: false, ro: null,
};
try { if (localStorage.getItem('rb.legend') === '0') M.legend = false; } catch (e) { /* ignore */ }
if (M.level === 99) TRACKS.forEach(t => M.open.add('@i:' + t.key)); // small boards show everything
const LEGEND = '<div class="legend" id="mmlegend"><button type="button" title="收起说明">×</button><b>怎么读</b>：节点挂在它继承的同赛道前作下面；节点越大、“后续”的数字越大，被本看板里的后续工作直接或间接继承得越多（不是引用数）。虚线框是未核实条目，变淡的节点不符合筛选、只为连接而保留。点击节点看详情，跨赛道的继承用橙色（前作）和蓝色（后续）连线标出。点圆圈展开或收起；拖动或滚动平移，Ctrl/⌘ 加滚轮或双指捏合缩放。</div>';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const colorOf = id => (TN[id.slice(3)] && TN[id.slice(3)].color) || '#888888';
// CJK punctuation that must not start a line; it may overhang the line it closes instead
const NO_START = /^[，。、；：！？）》」』】〉…”’,.;:!?)\]%·]$/;

function wrap(s, px, fs, maxL, bold) {
  const toks = String(s || '').match(/[\u2E80-\uFFFF]|[^\s\u2E80-\uFFFF]+|\s+/g) || [];
  const lines = [];
  let cur = '', w = 0;
  const push = () => { lines.push(cur.replace(/\s+$/, '')); cur = ''; w = 0; };
  toks.forEach(t => {
    if (/^\s+$/.test(t)) { if (cur) { cur += ' '; w += tw(' ', fs, bold); } return; }
    const d = tw(t, fs, bold);
    if (w + d > px && cur && !NO_START.test(t)) push();
    if (d > px) for (const ch of t) { const c = tw(ch, fs, bold); if (w + c > px && cur) push(); cur += ch; w += c; }
    else { cur += t; w += d; }
  });
  if (cur.trim()) push();
  if (lines.length > maxL) {
    const out = lines.slice(0, maxL);
    out[maxL - 1] = out[maxL - 1].replace(/.$/, '') + '…';
    return out;
  }
  return lines;
}

function visibleSet(ctx) {
  const vis = new Set();
  WORKS.forEach(w => {
    if (!ctx.passFilter(w)) return;
    for (let c = w.id; c && !vis.has(c); c = PAR[c]) vis.add(c);
  });
  return vis;
}
function matchSet(ctx) {
  if (!ctx.S.q) return null;
  const ms = new Set(['@root']);
  WORKS.forEach(w => {
    if (!ctx.passFilter(w) || !ctx.match(w)) return;
    for (let c = w.id; c && !ms.has(c); c = PAR[c]) ms.add(c);
  });
  return ms;
}
function isOpen(id, depth, ms) {
  if (ms) return true; // while searching, show every path to a match
  if (M.closed.has(id)) return false;
  if (M.open.has(id)) return true;
  if (id.startsWith('@i:')) return false;
  return depth < M.level;
}
function build(id, depth, show, ms) {
  const ch = (TK[id] || []).filter(c => show.has(c));
  const n = { id, depth, w: id[0] === '@' ? null : byId[id], kids: [], nh: ch.length };
  if (ch.length && isOpen(id, depth, ms)) n.kids = ch.map(c => build(c, depth + 1, show, ms));
  return n;
}
// number of shown works under a node that pass the current filters (connector nodes do not count)
function countIn(id, show, memo, ctx) {
  if (memo[id] !== undefined) return memo[id];
  let s = id[0] !== '@' && ctx.passFilter(byId[id]) ? 1 : 0;
  (TK[id] || []).forEach(c => { if (show.has(c)) s += countIn(c, show, memo, ctx); });
  return (memo[id] = s);
}
function dims(n, cnt) {
  if (n.id === '@root') { n.W = Math.max(120, Math.round(tw(TITLE, 15, true) + 36)); n.H = 44; return; }
  if (n.id.startsWith('@t:')) { n.label = `${TN[n.id.slice(3)].name}　${cnt}`; n.W = Math.max(150, Math.round(tw(n.label, 13, true) + 36)); n.H = 34; return; }
  if (n.id.startsWith('@i:')) { n.label = `无继承关系　${cnt}`; n.W = Math.max(150, Math.round(tw(n.label, 12, true) + 32)); n.H = 28; return; }
  const t = Math.log(1 + DSC[n.id]) / Math.log(1 + maxD);
  n.t = t; n.fs = 12 + 3 * t; n.fc = 10.5 + 1.5 * t;
  n.W = Math.round(214 + 66 * t);
  n.l1 = wrap(n.w.name, n.W - 92, n.fs, 2, true);
  n.l2 = wrap(n.w.contrib || n.w.idea || n.w.problem || '', n.W - 16, n.fc, 3);
  n.H = Math.round(10 + n.l1.length * (n.fs + 3) + n.l2.length * (n.fc + 3) + 8);
}
function walk(n, f) { f(n); n.kids.forEach(k => walk(k, f)); }
function layout(root, show, ctx) {
  const memo = {}, cw = [];
  let md = 0;
  walk(root, n => { dims(n, countIn(n.id, show, memo, ctx)); cw[n.depth] = Math.max(cw[n.depth] || 0, n.W); md = Math.max(md, n.depth); });
  const xs = [];
  let x = 0;
  for (let d = 0; d <= md; d++) { xs[d] = x; x += (cw[d] || 0) + 60; }
  (function sh(n) { n.kids.forEach(sh); n.ks = n.kids.reduce((a, k) => a + k.sh, 0); n.sh = Math.max(n.H + 12, n.ks); })(root);
  (function place(n, top) {
    n.x = xs[n.depth]; n.y = top + n.sh / 2;
    let t = top + (n.sh - n.ks) / 2;
    n.kids.forEach(k => { place(k, t); t += k.sh; });
  })(root, 0);
  return { w: Math.max(1, x - 36), h: Math.max(1, root.sh) };
}

function nodeSvg(n, ctx, ms) {
  let cls = 'mn', body;
  if (n.id === '@root') {
    body = `<rect class="fg" width="${n.W}" height="${n.H}" rx="22" fill="#2b3a55"/><text x="${n.W / 2}" y="${n.H / 2 + 5}" text-anchor="middle" fill="#fff" font-size="15" font-weight="700">${esc(TITLE)}</text>`;
  } else if (n.id.startsWith('@t:')) {
    body = `<rect class="fg" width="${n.W}" height="${n.H}" rx="17" fill="${colorOf(n.id)}"/><text x="${n.W / 2}" y="${n.H / 2 + 5}" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">${esc(n.label)}</text>`;
  } else if (n.id.startsWith('@i:')) {
    const c = colorOf(n.id);
    body = `<rect class="fg" width="${n.W}" height="${n.H}" rx="14" fill="${c}" fill-opacity=".14" stroke="${c}"/><text x="${n.W / 2}" y="${n.H / 2 + 4}" text-anchor="middle" fill="#223" font-size="12" font-weight="600">${esc(n.label)}</text>`;
  } else {
    const w = n.w, c = trackOf(w).color, d = DSC[w.id];
    if (!ctx.passFilter(w) || (ms && !ctx.match(w))) cls += ' dim';
    body = `<title>${esc(RB.tipText(w))}</title><rect width="${n.W}" height="${n.H}" rx="8" fill="#fff"/><rect class="fg" width="${n.W}" height="${n.H}" rx="8" fill="${c}" fill-opacity="${(0.07 + 0.5 * n.t).toFixed(2)}" stroke="${c}" stroke-width="${(1 + 2.5 * n.t).toFixed(1)}"${w.verified ? '' : ' stroke-dasharray="4 3"'}/>`;
    let yy = 8 + n.fs;
    body += `<text x="${n.W - 8}" y="${yy.toFixed(1)}" text-anchor="end" font-size="10"><tspan fill="#667">${esc(w.date || '')}</tspan>${d ? `<tspan dx="5" font-weight="700" fill="${c}">后续 ${d}</tspan>` : ''}</text>`;
    n.l1.forEach(l => { body += `<text x="8" y="${yy.toFixed(1)}" font-size="${n.fs.toFixed(1)}" font-weight="700" fill="#14213d">${esc(l)}</text>`; yy += n.fs + 3; });
    n.l2.forEach(l => { body += `<text x="8" y="${(yy + 2).toFixed(1)}" font-size="${n.fc.toFixed(1)}" fill="#2a3346">${esc(l)}</text>`; yy += n.fc + 3; });
  }
  if (n.nh > 0 && n.id !== '@root') {
    const o = n.kids.length > 0;
    body += `<g class="tg" data-tg="${esc(n.id)}"><title>${o ? '收起' : '展开 ' + n.nh + ' 项'}</title><circle cx="${n.W}" cy="${n.H / 2}" r="9" fill="#fff" stroke="#667"/><text x="${n.W}" y="${n.H / 2 + 4}" text-anchor="middle" font-size="${o ? 14 : 10}" fill="#334">${o ? '−' : n.nh}</text></g>`;
  }
  return `<g class="${cls}" data-id="${esc(n.id)}" transform="translate(${n.x},${(n.y - n.H / 2).toFixed(1)})">${body}</g>`;
}
function curve(x1, y1, x2, y2) { const mx = (x1 + x2) / 2; return `M${x1} ${y1.toFixed(1)}C${mx} ${y1.toFixed(1)},${mx} ${y2.toFixed(1)},${x2} ${y2.toFixed(1)}`; }
// lineage highlight between any two placed nodes: enter the target from the side facing the source;
// nodes in the same column are joined by a bracket on their right, so the line never runs behind
// the nodes stacked between them
function route(a, b) {
  const ar = a.x + a.W, br = b.x + b.W;
  if (b.x >= ar) return curve(ar, a.y, b.x, b.y);
  if (br <= a.x) return curve(a.x, a.y, br, b.y);
  const bx = Math.max(ar, br) + 46;
  return `M${ar} ${a.y.toFixed(1)}C${bx} ${a.y.toFixed(1)},${bx} ${b.y.toFixed(1)},${br} ${b.y.toFixed(1)}`;
}

function render(view, ctx) {
  M.view = view; M.ctx = ctx;
  const ms = matchSet(ctx), show = ms || visibleSet(ctx);
  show.add('@root');
  const root = build('@root', 0, show, ms);
  M.box = layout(root, show, ctx);
  M.last = root;
  M.pos = {};
  let ed = '', nd = '';
  walk(root, n => {
    M.pos[n.id] = { x: n.x, y: n.y, W: n.W, H: n.H };
    n.kids.forEach(k => {
      const c = k.w ? trackOf(k.w).color : colorOf(k.id);
      ed += `<path d="${curve(n.x + n.W, n.y, k.x, k.y)}" fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="${k.w ? (1.2 + 2 * k.t).toFixed(1) : 2.5}"/>`;
    });
    nd += nodeSvg(n, ctx, ms);
  });
  view.innerHTML = `<svg id="mm"><g id="vp"><g>${ed}</g><g id="xe"></g>${nd}</g></svg>${M.legend ? LEGEND : ''}`;
  const lg = view.querySelector('#mmlegend button');
  if (lg) lg.onclick = () => {
    M.legend = false;
    try { localStorage.setItem('rb.legend', '0'); } catch (e) { /* ignore */ }
    lg.parentNode.remove();
    if (!M.moved) fit('auto');
  };
  attach(view.querySelector('#mm'));
  if (!M.ro && window.ResizeObserver) {
    // refit when the drawer opens or the window changes size, unless the user has panned or zoomed
    M.ro = new ResizeObserver(() => { if (!M.moved && svgEl()) { fit('auto'); if (M.ctx.S.sel) ensureVisible(M.ctx.S.sel); } });
    M.ro.observe(view);
  }
  if (!M.fitted) { M.fitted = true; fit('auto'); } else apply();
  highlight();
}
function svgEl() { return M.view && M.view.querySelector('#mm'); }
function apply() {
  const g = M.view && M.view.querySelector('#vp');
  if (g) g.setAttribute('transform', `translate(${M.V.x.toFixed(1)},${M.V.y.toFixed(1)}) scale(${M.V.k.toFixed(4)})`);
}
function zoomAt(f, mx, my) {
  const k = clamp(M.V.k * f, 0.05, 3);
  M.V.x = mx - (mx - M.V.x) * k / M.V.k;
  M.V.y = my - (my - M.V.y) * k / M.V.k;
  M.V.k = k;
  apply();
}
function zoom(f) { const s = svgEl(); if (s) zoomAt(f, s.clientWidth / 2, s.clientHeight / 2); }
// space at the bottom taken by the legend, so fitting does not hide nodes behind it
function legendSpace() { const l = M.view && M.view.querySelector('#mmlegend'); return l ? l.offsetHeight + 16 : 0; }
// mode 'all': whole map on screen. mode 'auto': the same when it stays readable, otherwise fit
// the width and start at the top, so a tall expanded map can be read by scrolling down.
function fit(mode) {
  const s = svgEl();
  if (!s) return;
  const cw = s.clientWidth || 800, ch = Math.max(200, (s.clientHeight || 600) - legendSpace()), b = M.box;
  const k = clamp(Math.min((cw - 40) / b.w, (ch - 40) / b.h, 1), 0.02, 1);
  if (mode === 'all' || k >= 0.5) M.V = { k, x: (cw - b.w * k) / 2, y: (ch - b.h * k) / 2 };
  else {
    const kw = clamp((cw - 40) / b.w, 0.35, 1);
    M.V = { k: kw, x: Math.max(20, (cw - b.w * kw) / 2), y: 20 };
  }
  apply();
}
function attach(svg) {
  let d = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    d = { x: e.clientX, y: e.clientY, vx: M.V.x, vy: M.V.y, moved: false, target: e.target, id: e.pointerId };
  });
  svg.addEventListener('pointermove', e => {
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      d.moved = true;
      svg.classList.add('drag');
      try { svg.setPointerCapture(d.id); } catch (err) { /* ignore */ }
    }
    if (d.moved) { M.V.x = d.vx + dx; M.V.y = d.vy + dy; apply(); }
    if (d.moved) M.moved = true;
  });
  const end = e => {
    if (!d) return;
    const was = d;
    d = null;
    svg.classList.remove('drag');
    if (!was.moved && e.type === 'pointerup') click(was.target);
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { // pinch gestures arrive as ctrl+wheel
      const r = svg.getBoundingClientRect();
      // pinch sends many small deltas, a mouse wheel notch sends about 100: cap each step at ×1.65
      zoomAt(Math.exp(-clamp(e.deltaY, -50, 50) * 0.01), e.clientX - r.left, e.clientY - r.top);
      M.moved = true;
      return;
    }
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? svg.clientHeight : 1;
    M.V.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit;
    M.V.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit;
    M.moved = true;
    apply();
  }, { passive: false });
}
function click(target) {
  if (!target || !target.closest) return;
  const tg = target.closest('[data-tg]');
  if (tg) { toggle(tg.dataset.tg); return; }
  const g = target.closest('.mn');
  if (!g || g.dataset.id === '@root') return;
  if (g.dataset.id[0] === '@') toggle(g.dataset.id);
  else M.ctx.select(g.dataset.id);
}
function findNode(n, id) {
  if (n.id === id) return n;
  for (const k of n.kids) { const r = findNode(k, id); if (r) return r; }
  return null;
}
// re-render and keep `anchor` at the same place on screen
function rerender(anchor) {
  const before = anchor && M.pos[anchor];
  render(M.view, M.ctx);
  const after = anchor && M.pos[anchor];
  if (before && after) { M.V.x += (before.x - after.x) * M.V.k; M.V.y += (before.y - after.y) * M.V.k; apply(); }
}
function toggle(id) {
  const n = M.last && findNode(M.last, id);
  if (!n) return;
  if (n.kids.length) { M.open.delete(id); M.closed.add(id); } else { M.closed.delete(id); M.open.add(id); }
  M.moved = true; // keep the user's view from now on instead of refitting
  rerender(id);
}
function highlight() {
  const s = svgEl();
  if (!s) return;
  const sel = M.ctx.S.sel;
  s.querySelectorAll('.mn.sel').forEach(g => g.classList.remove('sel'));
  let h = '';
  if (sel && byId[sel] && M.pos[sel]) {
    const g = s.querySelector(`.mn[data-id="${sel}"]`);
    if (g) g.classList.add('sel');
    const up = lineage(sel, 'up'), dn = lineage(sel, 'down');
    const edge = (p, i, c) => {
      const a = M.pos[p], b = M.pos[i];
      if (!a || !b) return;
      const direct = p === sel || i === sel;
      h += `<path d="${route(a, b)}" fill="none" stroke="${c}" stroke-width="${direct ? 3 : 1.5}" stroke-opacity="${direct ? 0.85 : 0.35}"/>`;
    };
    [...up, sel].forEach(i => (byId[i].builds_on || []).forEach(p => { if (up.has(p)) edge(p, i, '#d9730d'); }));
    dn.forEach(i => (byId[i].builds_on || []).forEach(p => { if (dn.has(p) || p === sel) edge(p, i, '#1d6fd6'); }));
  }
  s.querySelector('#xe').innerHTML = h;
}
// pan just enough to bring the node into view (keeps as much of the surrounding map as possible)
function ensureVisible(id) {
  const s = svgEl(), p = M.pos[id];
  if (!s || !p) return;
  const cw = s.clientWidth, ch = s.clientHeight - legendSpace(), m = 16;
  const k = M.V.k;
  const l = M.V.x + p.x * k, r = l + p.W * k, t = M.V.y + (p.y - p.H / 2) * k, b = t + p.H * k;
  let dx = 0, dy = 0;
  if (r - l > cw - 2 * m || l < m) dx = m - l; else if (r > cw - m) dx = cw - m - r;
  if (b - t > ch - 2 * m || t < m) dy = m - t; else if (b > ch - m) dy = ch - m - b;
  if (dx || dy) { M.V.x += dx; M.V.y += dy; apply(); }
}
function select(id, reveal) {
  if (!svgEl()) return;
  if (id && reveal && byId[id] && !M.pos[id]) {
    for (let c = PAR[id]; c; c = PAR[c]) { M.closed.delete(c); M.open.add(c); }
    rerender(null);
  }
  if (!M.moved) fit('auto'); // the drawer may have just narrowed the map
  highlight();
  if (id && reveal) ensureVisible(id);
}
function relayout() { if (M.view) { M.moved = false; render(M.view, M.ctx); fit('auto'); } }
function setLevel(n) { M.level = n; M.open.clear(); M.closed.clear(); relayout(); }
function expandAll() { M.level = 99; M.closed.clear(); TRACKS.forEach(t => M.open.add('@i:' + t.key)); relayout(); }

RB.mind = {
  render, select, setLevel, expandAll, level: () => M.level,
  fit: () => { M.moved = false; fit('all'); },
  zoom: f => { M.moved = true; zoom(f); },
};
})();
