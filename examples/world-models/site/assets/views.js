/* Board page: filters, swimlane timeline, evolution tree, selection and URL hash. */
(function () {
'use strict';
const RB = window.RB;
const { BOARD, WORKS, byId, TRACKS, KINDS, $, esc, trackOf, mnum, lineage, tw } = RB;
const view = $('#view'), dr = $('#drawer');
if (!BOARD) { RB.notBuilt(view); return; }
document.title = BOARD.title;
$('#title').textContent = BOARD.title;

const S = { view: 'mind', q: '', kind: '', org: '', vonly: false, off: new Set(), sel: null, all: false, px: 22, first: true };

function orgTokens(o) {
  if (!o) return [];
  const s = String(o);
  // Orgs are separated by 、 (see schema). Only fall back to commas when no 、 is used,
  // so names like "University of Science and Technology" or "Texas A&M" stay whole.
  const parts = /[、；;]/.test(s) ? s.split(/[、；;]/) : s.split(/[,，/]/);
  return parts.map(x => x.trim()).filter(x => x.length > 1 && x.length < 80);
}
const orgCount = {};
WORKS.forEach(w => new Set(orgTokens(w.org)).forEach(t => { orgCount[t] = (orgCount[t] || 0) + 1; }));
WORKS.forEach(w => {
  w._h = [w.name, w.title, w.org, w.venue, w.contrib, w.problem, w.idea, w.result, (w.tags || []).join(' '), w.id].join(' ').toLowerCase();
});
function passFilter(w) {
  if (S.off.has(w.track)) return false;
  if (S.kind && w.kind !== S.kind) return false;
  if (S.org && !orgTokens(w.org).includes(S.org)) return false;
  if (S.vonly && !w.verified) return false;
  return true;
}
function match(w) { return !S.q || S.q.toLowerCase().split(/\s+/).every(t => w._h.includes(t)); }

/* ---------- swimlane timeline ---------- */
const LBL = 112, AX = 46, PAD = 16, ROW = 19, LABEL_ROOM = 180; // LABEL_ROOM: space for names after the last month
let POS = {};
const datedYears = WORKS.filter(w => w.date).map(w => +w.date.slice(0, 4));
const Y0 = datedYears.length ? Math.min(...datedYears) : new Date().getFullYear();
const Y1 = datedYears.length ? Math.max(...datedYears) : Y0;
const M0 = Y0 * 12, MN = (Y1 + 1) * 12 - M0;

function renderLane() {
  // first time: small boards shrink the scale so the whole range fits; large boards keep the
  // scale and jump past the sparse early years instead
  let jump = false;
  if (S.first) {
    S.first = false;
    const avail = view.clientWidth - LBL - PAD * 2 - LABEL_ROOM - 4;
    if (WORKS.length <= 60 && avail > 0 && MN * S.px > avail) { S.px = Math.max(8, Math.floor(avail / MN)); $('#zoom').value = String(S.px); }
    else jump = true;
  }
  const px = S.px, list = WORKS.filter(passFilter);
  const Wd = PAD * 2 + MN * px + LABEL_ROOM;
  const X = d => PAD + (mnum(d) - M0) * px + px / 2;
  let y = 0, nodes = '', bands = '';
  const info = [];
  POS = {};
  TRACKS.filter(t => !S.off.has(t.key)).forEach(t => {
    const items = list.filter(w => w.track === t.key && w.date)
      .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id < b.id ? -1 : 1));
    const rows = [];
    const placed = items.map(w => {
      const x = X(w.date);
      let r = 0;
      while (rows[r] !== undefined && x < rows[r] + 6) r++;
      rows[r] = x + tw(w.name, 11) + 16;
      return [w, x, r];
    });
    const h = Math.max(44, rows.length * ROW + 18);
    bands += `<rect x="0" y="${y}" width="${Wd}" height="${h}" fill="${t.color}" opacity="0.05"/><line x1="0" x2="${Wd}" y1="${y + h}" y2="${y + h}" stroke="#e5e8ec"/>`;
    placed.forEach(([w, x, r]) => {
      const yy = y + 14 + r * ROW;
      POS[w.id] = { x, y: yy };
      nodes += `<g class="node${w.verified ? '' : ' unv'}" data-id="${esc(w.id)}"><title>${esc(RB.tipText(w))}</title><circle cx="${x}" cy="${yy}" r="5" fill="${t.color}" fill-opacity="${w.verified ? 1 : 0.45}" stroke="${t.color}" stroke-width="1.5"/><text x="${x + 8}" y="${yy + 4}">${esc(w.name)}</text></g>`;
    });
    info.push({ t, h, n: items.length });
    y += h;
  });
  const H = y + 10;
  let grid = '', ax = '', st = '';
  for (let yr = Y0; yr <= Y1 + 1; yr++) {
    const gx = PAD + (yr * 12 - M0) * px;
    grid += `<line x1="${gx}" x2="${gx}" y1="0" y2="${H}" stroke="#d9dde3"/>`;
    if (yr > Y1) break;
    ax += `<line x1="${gx}" x2="${gx}" y1="20" y2="${AX}" stroke="#aab"/><text x="${gx + 4}" y="40" font-size="12" font-weight="600" fill="#334">${yr}</text>`;
    if (px >= 16) for (let q = 3; q < 12; q += 3) {
      const qx = gx + q * px;
      grid += `<line x1="${qx}" x2="${qx}" y1="0" y2="${H}" stroke="#f0f1f4"/>`;
      ax += `<line x1="${qx}" x2="${qx}" y1="34" y2="${AX}" stroke="#ccd"/>`;
    }
  }
  (BOARD.stages || []).forEach(s => {
    const a = Math.max(PAD, s.from ? PAD + (mnum(s.from) - M0) * px : PAD);
    const b = Math.min(PAD + MN * px, s.to ? PAD + (mnum(s.to) + 1 - M0) * px : PAD + MN * px);
    if (b <= a) return;
    const fill = RB.isColor(s.color) ? s.color : '#eef1f5';
    st += `<g><title>${esc(s.name)}${s.note ? '：' + esc(s.note) : ''}</title><rect x="${a}" y="2" width="${b - a}" height="16" fill="${fill}" stroke="#fff"/>${b - a > tw(s.name, 11) + 8 ? `<text x="${a + 4}" y="14" font-size="11" fill="#445">${esc(s.name)}</text>` : ''}</g>`;
  });
  const lab = info.map(l => `<div style="height:${l.h}px;border-left-color:${l.t.color};color:${l.t.color}">${esc(l.t.name)}<span>${l.n} 项</span></div>`).join('');
  // the grid must be as wide as its columns, otherwise the sticky label column stops following the scroll
  const ud = list.filter(w => !w.date);
  const undated = ud.length ? `<div class="undated" style="width:${Math.max(320, view.clientWidth)}px"><b>日期未知（${ud.length}）</b>：${ud.map(w => {
    const c = trackOf(w).color;
    return `<span class="pill" data-id="${esc(w.id)}" style="border-color:${c};color:${c}">${esc(w.name)}</span>`;
  }).join('')}</div>` : '';
  view.innerHTML = `<div class="lane" style="width:${LBL + Wd}px;grid-template-columns:${LBL}px ${Wd}px">
<div class="lane-corner">${(BOARD.stages || []).length ? '阶段为示意<br>' : ''}虚线圈：未核实</div>
<div class="lane-axis"><svg width="${Wd}" height="${AX}">${st}${ax}</svg></div>
<div class="lane-labels">${lab}</div>
<div><svg id="lane" width="${Wd}" height="${H}"><g>${bands}${grid}</g><g id="edges"></g>${nodes}</svg></div>${undated}</div>`;
  drawEdges();
  if (jump) {
    const ds = list.filter(w => w.date).map(w => w.date).sort();
    if (ds.length) view.scrollLeft = Math.max(0, X(ds[Math.floor(ds.length * 0.1)]) - 60);
  }
}

function curve(a, b) { const mx = (a.x + b.x) / 2; return `M${a.x} ${a.y}C${mx} ${a.y},${mx} ${b.y},${b.x} ${b.y}`; }
function drawEdges() {
  const svg = $('#lane');
  if (!svg) return;
  let s = '';
  if (S.all) WORKS.forEach(w => (w.builds_on || []).forEach(p => {
    if (POS[w.id] && POS[p]) s += `<path d="${curve(POS[p], POS[w.id])}" fill="none" stroke="#99a" stroke-width="1" opacity=".3"/>`;
  }));
  let up = new Set(), dn = new Set();
  if (S.sel && byId[S.sel]) {
    up = lineage(S.sel, 'up');
    dn = lineage(S.sel, 'down');
    const pairs = [];
    [...up, S.sel].forEach(i => (byId[i].builds_on || []).forEach(p => { if (up.has(p)) pairs.push([p, i, '#d9730d']); }));
    dn.forEach(i => (byId[i].builds_on || []).forEach(p => { if (dn.has(p) || p === S.sel) pairs.push([p, i, '#1d6fd6']); }));
    // direct links of the selected work are drawn strong, indirect ones faint, so big lineages stay readable
    pairs.forEach(([p, i, c]) => {
      if (!POS[p] || !POS[i]) return;
      const direct = p === S.sel || i === S.sel;
      s += `<path d="${curve(POS[p], POS[i])}" fill="none" stroke="${c}" stroke-width="${direct ? 2.2 : 1}" opacity="${direct ? 0.9 : 0.3}"/>`;
    });
  }
  svg.querySelector('#edges').innerHTML = s;
  svg.querySelectorAll('.node').forEach(g => {
    const id = g.dataset.id, w = byId[id], sel = id === S.sel;
    const on = !S.sel || sel || up.has(id) || dn.has(id);
    g.classList.toggle('dim', !(on && match(w)));
    const c = g.querySelector('circle');
    c.setAttribute('r', sel ? 8 : 5);
    c.setAttribute('stroke', sel ? '#000' : trackOf(w).color);
    c.setAttribute('stroke-width', sel ? 2.5 : 1.5);
  });
}

/* ---------- evolution tree: track → first tag → works ---------- */
function renderTree() {
  const list = WORKS.filter(w => passFilter(w) && match(w));
  if (!list.length) { view.innerHTML = '<div class="empty">没有符合条件的工作。</div>'; return; }
  let h = '<div class="tree">';
  TRACKS.filter(t => !S.off.has(t.key)).forEach(t => {
    const items = list.filter(w => w.track === t.key);
    if (!items.length) return;
    const g = {};
    items.forEach(w => { const k = (w.tags && w.tags[0]) || '其他'; (g[k] = g[k] || []).push(w); });
    if (Object.keys(g).length > 3) {
      const small = [];
      Object.keys(g).forEach(k => { if (k !== '其他' && g[k].length < 3) { small.push(...g[k]); delete g[k]; } });
      if (small.length) g['其他'] = (g['其他'] || []).concat(small);
    }
    h += `<details open><summary style="color:${t.color}">${esc(t.name)}（${items.length}）</summary>`;
    Object.keys(g).sort((a, b) => (a === '其他') - (b === '其他') || g[b].length - g[a].length).forEach(k => {
      h += `<details open class="sub"><summary>${esc(k)}（${g[k].length}）</summary>`;
      g[k].sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1).forEach(w => {
        const par = (w.builds_on || []).filter(p => byId[p]).map(p => byId[p].name).join('、');
        h += `<div class="it${S.sel === w.id ? ' sel' : ''}" data-id="${esc(w.id)}"><span class="d">${esc(w.date || '—')}</span><span class="n" style="color:${t.color}">${esc(w.name)}${w.verified ? '' : '<sup title="未核实">?</sup>'}</span><span class="p">${esc(w.contrib || w.problem || '')}${par ? ` <span class="muted">← ${esc(par)}</span>` : ''}</span></div>`;
      });
      h += '</details>';
    });
    h += '</details>';
  });
  view.innerHTML = h + '</div>';
}

/* ---------- dispatch, selection, hash ---------- */
const ctx = { S, passFilter, match, select: id => select(id) };
function render() {
  $('#mindctl').classList.toggle('on', S.view === 'mind');
  $('#lanectl').classList.toggle('on', S.view === 'lane');
  view.classList.toggle('mind', S.view === 'mind');
  const n = WORKS.filter(passFilter).length, v = WORKS.filter(w => w.verified).length;
  const hit = S.q ? `，命中 ${WORKS.filter(w => passFilter(w) && match(w)).length} 项` : '';
  $('#stat').textContent = `共 ${WORKS.length} 项，当前显示 ${n} 项，已核实 ${v} 项${hit}${BOARD.built ? ' · 更新于 ' + BOARD.built : ''}`;
  if (!WORKS.length) { view.innerHTML = '<div class="empty">还没有收录任何工作。把条目写进 <code>works/</code>，再运行 <code>python3 build.py</code>。</div>'; return; }
  if (S.view === 'lane') renderLane();
  else if (S.view === 'tree') renderTree();
  else RB.mind.render(view, ctx);
}
function scrollToSel() {
  const p = S.sel && POS[S.sel];
  if (!p) return;
  const vx = p.x + LBL, vy = p.y + AX;
  if (vx < view.scrollLeft + LBL + 40 || vx > view.scrollLeft + view.clientWidth - 220) view.scrollLeft = Math.max(0, vx - view.clientWidth / 3);
  if (vy < view.scrollTop + AX + 20 || vy > view.scrollTop + view.clientHeight - 40) view.scrollTop = Math.max(0, vy - view.clientHeight / 2);
}
const drawerOpts = { onSelect: id => select(id), lineageNote: '在时间线和思维导图里选中后，用橙色和蓝色连线显示' };
function select(id) {
  if (id && !byId[id]) return;
  S.sel = id || null;
  RB.drawer(dr, S.sel, drawerOpts);
  writeHash();
  if (S.view === 'mind') RB.mind.select(S.sel, true);
  else if (S.view === 'lane') { drawEdges(); scrollToSel(); }
  else view.querySelectorAll('.tree .it').forEach(e => e.classList.toggle('sel', e.dataset.id === S.sel));
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { v: p.get('v'), w: p.get('w') };
}
function writeHash() {
  const p = new URLSearchParams();
  if (S.view !== 'mind') p.set('v', S.view);
  if (S.sel) p.set('w', S.sel);
  const h = p.toString();
  history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
}
function setView(v) {
  S.view = v;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  render();
  if (S.sel) select(S.sel); else writeHash();
}

function init() {
  const chips = $('#chips');
  chips.innerHTML = TRACKS.map(t => `<span class="chip" data-k="${esc(t.key)}" title="${esc(t.desc || '点击隐藏或显示这个赛道')}" style="border-color:${t.color};color:${t.color};background:${RB.rgba(t.color, 0.09)}">${esc(t.name)} ${WORKS.filter(w => w.track === t.key).length}</span>`).join('');
  chips.onclick = e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    const k = c.dataset.k;
    if (S.off.has(k)) S.off.delete(k); else S.off.add(k);
    c.classList.toggle('off', S.off.has(k));
    render();
  };
  const kinds = [...new Set(WORKS.map(w => w.kind))];
  $('#kind').insertAdjacentHTML('beforeend', kinds.map(k => `<option value="${esc(k)}">${esc(KINDS[k] || k)}</option>`).join(''));
  const minOrg = WORKS.length > 100 ? 3 : 2;
  const orgs = Object.keys(orgCount).filter(o => orgCount[o] >= minOrg).sort((a, b) => orgCount[b] - orgCount[a]);
  $('#org').insertAdjacentHTML('beforeend', orgs.map(o => `<option value="${esc(o)}">${esc(o)}（${orgCount[o]}）</option>`).join(''));
  $('#org').style.display = orgs.length ? '' : 'none';
  $('#kind').onchange = e => { S.kind = e.target.value; render(); };
  $('#org').onchange = e => { S.org = e.target.value; render(); };
  $('#vonly').onchange = e => { S.vonly = e.target.checked; render(); };
  $('#alledges').onchange = e => { S.all = e.target.checked; drawEdges(); };
  $('#zoom').oninput = e => {
    const old = S.px, c = (view.scrollLeft + view.clientWidth / 2 - LBL - PAD) / old;
    S.px = +e.target.value;
    renderLane();
    view.scrollLeft = Math.max(0, c * S.px + LBL + PAD - view.clientWidth / 2);
  };
  let tm;
  $('#q').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { S.q = e.target.value.trim(); render(); }, 180); };
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== S.view) setView(b.dataset.v); };
  view.addEventListener('click', e => {
    if (S.view === 'mind') return; // the mind map handles its own clicks
    const g = e.target.closest('[data-id]');
    if (g) select(g.dataset.id);
  });
  $('#mlevel').onchange = e => RB.mind.setLevel(+e.target.value);
  $('#mexp').onclick = () => { $('#mlevel').value = '99'; RB.mind.expandAll(); };
  $('#mcol').onclick = () => { $('#mlevel').value = '1'; RB.mind.setLevel(1); };
  $('#mfit').onclick = () => RB.mind.fit();
  $('#mzin').onclick = () => RB.mind.zoom(1.25);
  $('#mzout').onclick = () => RB.mind.zoom(0.8);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') select(null); });
  const h = readHash();
  if (h.v === 'lane' || h.v === 'tree') S.view = h.v;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  $('#mlevel').value = String(RB.mind.level());
  // open the drawer before the first render so the views size themselves to the remaining width
  if (h.w && byId[h.w]) { S.sel = h.w; RB.drawer(dr, S.sel, drawerOpts); }
  render();
  if (h.w && byId[h.w]) select(h.w);
}
init();
})();
