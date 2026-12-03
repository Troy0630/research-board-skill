/* Trends page: text from data/synthesis.js plus a track × period heatmap computed from the works. */
(function () {
'use strict';
const RB = window.RB;
const { BOARD, WORKS, byId, TRACKS, TN, $, esc, rich, rgba, isColor } = RB;
const doc = $('#doc'), dr = $('#drawer');
if (!BOARD) { RB.notBuilt(doc); return; }
const SY = window.SYNTHESIS || {};
const name = SY.title || '发展趋势';
document.title = `${BOARD.title}：${name}`;
$('#title').textContent = `${BOARD.title}：${name}`;
$('#sub').textContent = `依据看板 ${WORKS.length} 项条目归纳 · 点击带虚线的工作名看详情`;

const CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];
const cn = n => (n >= 0 && n <= 10 ? CN[n] : String(n));
const dates = WORKS.filter(w => w.date).map(w => w.date).sort();
const last = dates.length ? dates[dates.length - 1] : null;
const lastTxt = last ? `收录截至 ${last.slice(0, 4)} 年 ${+last.slice(5, 7)} 月` : '';

function heatmap() {
  if (!dates.length) return { title: '各赛道的收录数', html: '<div class="note">还没有带日期的条目。</div>' };
  const cfg = BOARD.heatmap || {};
  const years = dates.map(d => +d.slice(0, 4));
  const lastY = years[years.length - 1];
  const from = cfg.from || years[Math.floor((years.length - 1) * 0.05)];
  const unit = cfg.unit || (lastY - from < 5 ? 'half' : 'year');
  const per = { year: 1, half: 2, quarter: 4 }[unit] || 2;
  const cols = [];
  for (let y = from; y <= lastY; y++) for (let p = 1; p <= per; p++) cols.push([y, p]);
  const cnt = {};
  let mx = 1, early = 0, nodate = 0;
  WORKS.forEach(w => {
    if (!w.date) { nodate++; return; }
    const y = +w.date.slice(0, 4), p = Math.ceil(+w.date.slice(5, 7) / (12 / per));
    if (y < from) { early++; return; }
    const k = `${w.track}|${y}|${p}`;
    cnt[k] = (cnt[k] || 0) + 1;
    mx = Math.max(mx, cnt[k]);
  });
  const lab = ([y, p]) => per === 1 ? `${y}` : per === 2 ? `${y} ${p === 1 ? '上' : '下'}` : `${y} Q${p}`;
  let h = `<table class="heat"><tr><th class="t">赛道</th>${cols.map(c => `<th>${lab(c)}</th>`).join('')}</tr>`;
  TRACKS.forEach(t => {
    h += `<tr><th class="t" style="color:${t.color}">${esc(t.name)}</th>` + cols.map(([y, p]) => {
      const v = cnt[`${t.key}|${y}|${p}`] || 0;
      return v ? `<td style="background:${rgba(t.color, 0.12 + 0.68 * v / mx)};${v / mx > 0.6 ? 'color:#fff;font-weight:600' : ''}">${v}</td>` : '<td class="z">·</td>';
    }).join('') + '</tr>';
  });
  h += '<tr class="sum"><th class="t">合计</th>' + cols.map(([y, p]) => `<td>${TRACKS.reduce((s, t) => s + (cnt[`${t.key}|${y}|${p}`] || 0), 0)}</td>`).join('') + '</tr></table>';
  const left = [early ? `${from} 年以前的 ${early} 项` : '', nodate ? `日期未知的 ${nodate} 项` : ''].filter(Boolean).join('和');
  const note = `颜色越深收录越多。${lastTxt}${left ? '；' + left + '未列入' : ''}。`;
  return { title: `各赛道${{ 1: '每年', 2: '每半年', 4: '每季度' }[per]}的收录数`, html: `<div class="heatwrap">${h}</div><div class="note">${esc(note)}</div>` };
}

const palette = TRACKS.map(t => t.color).concat(['#2a8fa8', '#c2410c', '#c98a14', '#c0392b', '#d1478b']);
const trends = (SY.trends || []).map((t, i) => {
  const c = [t.color, t.track && TN[t.track] && TN[t.track].color, palette[i % palette.length]].find(isColor) || '#2f6fd0';
  return `<div class="card" style="--c:${c}"><h3><i>${i + 1}</i>${rich(t.title)}</h3>${t.summary ? `<p>${rich(t.summary)}</p>` : ''}${(t.points || []).length ? `<ul>${t.points.map(p => `<li>${rich(p)}</li>`).join('')}</ul>` : ''}${t.counter ? `<div class="but"><b>${esc(t.counter.label || '反证')}：</b>${rich(t.counter.text)}</div>` : ''}</div>`;
}).join('');
const open = (SY.open || []).map(o => `<li>${o.label ? `<b>${rich(o.label)}：</b>` : ''}${rich(o.text)}</li>`).join('');
const unv = WORKS.filter(w => !w.verified).length;
const cav = [
  esc(`数量是本看板的收录量，不等于领域全量${lastTxt ? '；' + lastTxt : ''}。`),
  !WORKS.length ? '' : unv ? `${WORKS.length} 项里 ${unv} 项未核实，工作名后带 <sup class="q">?</sup> 的就是未核实条目。` : `${WORKS.length} 项都已对照来源核实。`,
].concat((SY.caveats || []).map(rich)).filter(Boolean).map(x => `<li>${x}</li>`).join('');
const hm = heatmap();
const lead = SY.lead && SY.lead.claim ? `<div class="lead"><div class="c">${rich(SY.lead.claim)}</div>${SY.lead.note ? `<div class="n">${rich(SY.lead.note)}</div>` : ''}</div>` : '';
const empty = !lead && !trends ? '<div class="notice">还没有写趋势总结：编辑 <code>synthesis.json</code>，再运行 <code>python3 build.py</code>。</div>' : '';
const nT = (SY.trends || []).length;
doc.innerHTML = `${lead}${empty}
<h2>${esc(hm.title)}</h2>${hm.html}
${trends ? `<h2>${esc(SY.trends_title || cn(nT) + '个趋势')}</h2>${trends}` : ''}
${open ? `<h2>还没解决的</h2><ol class="open">${open}</ol>` : ''}
<h2>口径说明</h2><ul class="cav">${cav}</ul>`;

function show(id) {
  RB.drawer(dr, id, {
    onSelect: show,
    extra: w => `<div class="sec">在看板中</div><div><a href="index.html#w=${encodeURIComponent(w.id)}">在完整看板里定位 →</a></div>`,
  });
}
doc.addEventListener('click', e => {
  const a = e.target.closest('a.w');
  if (!a) return;
  e.preventDefault();
  if (a.dataset.id && byId[a.dataset.id]) show(a.dataset.id);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') show(null); });
})();
