/* Shared data helpers and the detail drawer. Data comes from data/*.js written by build.py. */
(function () {
'use strict';
const BOARD = window.BOARD || null;
const WORKS = (window.WORKS || []).slice();
const DETAILS = window.DETAILS || {};
const byId = {};
WORKS.forEach(w => { byId[w.id] = w; });
const kids = {};
WORKS.forEach(w => (w.builds_on || []).forEach(p => { if (byId[p]) (kids[p] = kids[p] || []).push(w.id); }));
const TRACKS = BOARD ? BOARD.tracks : [];
const TN = {};
TRACKS.forEach(t => { TN[t.key] = t; });
const NONE = { key: '', name: '未分类', color: '#888888' };
const KINDS = (BOARD && BOARD.kinds) || {};
const SOURCES = (BOARD && BOARD.sources) || {};
const SECTIONS = (BOARD && BOARD.sections) || {};
const DEFAULT_SECTIONS = ['背景与动机', '具体做法', '实验与结果', '局限与讨论'];

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trackOf = w => TN[w.track] || NONE;
const mnum = d => { if (!d) return null; const p = d.split('-'); return (+p[0]) * 12 + (+p[1] || 1) - 1; };
const safeUrl = u => (typeof u === 'string' && /^https?:\/\//i.test(u)) ? u : null;
const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
// text width in px, measured with the page font (falls back to an estimate without canvas)
const measure = (() => { try { return document.createElement('canvas').getContext('2d'); } catch (e) { return null; } })();
const FONT = (document.body && getComputedStyle(document.body).fontFamily) || 'sans-serif';
const twCache = new Map();
function tw(s, fs, bold) {
  s = String(s);
  const key = (bold ? 'b' : 'n') + fs + '|' + s;
  let v = twCache.get(key);
  if (v === undefined) {
    if (measure) { measure.font = `${bold ? 700 : 400} ${fs}px ${FONT}`; v = measure.measureText(s).width; }
    else { v = 0; for (const ch of s) v += ch.charCodeAt(0) > 0x2E7F ? fs : fs * 0.62; }
    if (twCache.size > 50000) twCache.clear();
    twCache.set(key, v);
  }
  return v;
}
const tipText = w => `${w.name}　${w.date || ''}\n${w.contrib || ''}`;

// ancestors ('up') or descendants ('down') through builds_on, transitively
function lineage(id, dir) {
  const seen = new Set(), st = [id];
  while (st.length) {
    const c = st.pop();
    const nx = dir === 'up' ? ((byId[c] && byId[c].builds_on) || []).filter(p => byId[p]) : (kids[c] || []);
    nx.forEach(n => { if (n !== id && !seen.has(n)) { seen.add(n); st.push(n); } });
  }
  return seen;
}

// Escape text, then turn [[id]] / [[id|label]] into work links and **x** into bold.
function rich(s) {
  let h = esc(s);
  h = h.replace(/\[\[([a-z0-9-]+)(?:\|([^\]]*))?\]\]/g, (m, id, label) => {
    const w = byId[id];
    const text = label || (w ? esc(w.name) : id);
    if (!w) return `<a class="w miss" title="看板里没有这一项">${text}</a>`;
    return `<a class="w" href="#" data-id="${id}" title="${esc(tipText(w))}">${text}${w.verified ? '' : '<sup title="未核实">?</sup>'}</a>`;
  });
  return h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

function notBuilt(el) {
  el.innerHTML = '<div class="empty">还没有生成数据。在看板目录运行 <code>python3 build.py</code>，然后刷新页面。</div>';
}

let mode = 'brief';
try { if (localStorage.getItem('rb.drawer') === 'full') mode = 'full'; } catch (e) { /* storage disabled */ }

// Render work `id` into the drawer element. opt.onSelect(id|null) handles lineage links and closing.
function drawer(el, id, opt) {
  opt = opt || {};
  const w = id && byId[id];
  if (!w) { el.classList.add('hide'); el.innerHTML = ''; el.dataset.cur = ''; return; }
  const t = trackOf(w), dt = DETAILS[w.id], L = SECTIONS[w.kind] || DEFAULT_SECTIONS;
  const sec = (a, b) => b ? `<div class="sec">${esc(a)}</div><div>${esc(b)}</div>` : '';
  const lst = (a, arr, tag) => arr && arr.length ? `<div class="sec">${esc(a)}</div><${tag}>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</${tag}>` : '';
  const lk = ids => ids.length ? ids.map(i => `<button type="button" class="lnk" data-go="${esc(i)}">${esc(byId[i].name)}</button>`).join('') : '<span class="muted">无</span>';
  const brief = sec('核心贡献', w.contrib) + sec('要解决的问题', w.problem) + sec('核心做法', w.idea) + sec('关键结果', w.result) + sec('读的时候注意', w.caveat);
  const full = dt
    ? sec('核心贡献', w.contrib) + sec(L[0], dt.background) + lst(L[1], dt.method, 'ol') + lst(L[2], dt.experiment, 'ul') + lst(L[3], dt.limits, 'ul') + sec('读的时候注意', w.caveat)
    : `<div class="hint">这一项还没有详细介绍，先显示简版。</div>${brief}`;
  const up = lineage(w.id, 'up'), dn = lineage(w.id, 'down');
  const url = safeUrl(w.url);
  const color = isColor(t.color) ? t.color : '#888888';
  const src = w.source ? `<div class="src">${esc(SOURCES[w.source] || w.source)}${w.source_note ? '：' + esc(w.source_note) : ''}</div>` : '';
  el.classList.remove('hide');
  el.classList.toggle('full', mode === 'full' && !!dt);
  el.innerHTML = `<button type="button" class="x" data-close title="关闭（Esc）">×</button><h2>${esc(w.name)}</h2>
${w.title && w.title !== w.name ? `<div class="ttl">${esc(w.title)}</div>` : ''}
<div class="meta"><span class="badge" style="background:${color}">${esc(t.name)}</span><span class="badge ${w.verified ? 'b-ver' : 'b-unv'}">${w.verified ? '已核实' : '未核实'}</span>${w.audited ? '<span class="badge b-aud">已抽检</span>' : ''}${esc(KINDS[w.kind] || w.kind)} · ${esc(w.date || '日期未知')}${w.org ? ' · ' + esc(w.org) : ''}${w.venue ? ' · ' + esc(w.venue) : ''}</div>
<div>${(w.tags || []).map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>
<div class="seg"><button type="button" data-m="brief"${mode === 'brief' ? ' class="on"' : ''}>简版</button><button type="button" data-m="full"${mode === 'full' ? ' class="on"' : ''}>详细${dt ? '' : '（暂无）'}</button></div>
${mode === 'full' ? full : brief}
${src}
<div class="sec">继承或批评的工作（直接）</div><div>${lk((w.builds_on || []).filter(p => byId[p]))}</div>
<div class="sec">被后续工作继承（直接）</div><div>${lk(kids[w.id] || [])}</div>
<div class="sec">完整谱系</div><div class="muted">祖先 ${up.size} 项，后代 ${dn.size} 项${opt.lineageNote ? '（' + esc(opt.lineageNote) + '）' : ''}</div>
${url ? `<div class="sec">原文</div><div><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a></div>` : ''}
${opt.extra ? opt.extra(w) : ''}`;
  if (el.dataset.cur !== w.id) { el.dataset.cur = w.id; el.scrollTop = 0; }
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-close')) { if (opt.onSelect) opt.onSelect(null); return; }
    if (b.dataset.go) { if (opt.onSelect) opt.onSelect(b.dataset.go); return; }
    if (b.dataset.m && b.dataset.m !== mode) {
      mode = b.dataset.m;
      try { localStorage.setItem('rb.drawer', mode); } catch (e2) { /* ignore */ }
      drawer(el, id, opt);
    }
  };
}

window.RB = { BOARD, WORKS, DETAILS, byId, kids, TRACKS, TN, KINDS, $, esc, trackOf, mnum, safeUrl, isColor, rgba, tw, tipText, lineage, rich, notBuilt, drawer };
})();
