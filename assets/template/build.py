#!/usr/bin/env python3
"""Validate a research board and export it for the static site.

Usage:  python3 build.py [--strict]

Reads the files next to this script:
  board.json        title, tracks, kinds, stages, heatmap settings
  works/<id>.json   one record per work (files starting with "_" are drafts and skipped)
  synthesis.json    text of the trends page (optional)

Writes site/data/{board,works,details,synthesis}.js and refreshes the ?v= stamps in
site/*.html. Nothing is written when validation finds errors.
"""
import argparse
import json
import re
import sys
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"

ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
YEAR_RE = re.compile(r"^\d{4}$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
URL_RE = re.compile(r"^https?://[^\s\"'<>]+$")
REF_RE = re.compile(r"\[\[([^\]|]*)(?:\|([^\]]*))?\]\]")
TOKEN_RE = re.compile(r"\{\{(.*?)\}\}")

SOURCES = {
    "fulltext": "依据原文全文",
    "abstract": "只依据摘要",
    "official": "依据官方页面",
    "secondary": "依据第三方报道",
}
DEFAULT_KINDS = {
    "paper": "论文", "benchmark": "基准", "survey": "综述",
    "system": "系统", "product": "产品", "report": "报告",
}
DEFAULT_SECTIONS = {
    "paper": ["背景与动机", "具体做法", "实验与结果", "局限与讨论"],
    "system": ["背景与动机", "具体做法", "实验与结果", "局限与讨论"],
    "benchmark": ["背景与动机", "数据与评测设计", "评测结果与发现", "局限与讨论"],
    "survey": ["背景与动机", "分类框架", "主要结论", "局限与讨论"],
    "product": ["背景", "功能与机制", "官方披露的效果与范围", "限制"],
    "report": ["背景", "主要内容", "数据与结论", "局限"],
}
REQUIRED = ("id", "name", "kind", "track", "contrib", "problem", "idea",
            "source", "source_note", "verified")
OPTIONAL = ("title", "date", "org", "venue", "url", "tags", "result", "caveat",
            "builds_on", "audited", "detail")
TEXT_FIELDS = ("name", "title", "org", "venue", "contrib", "problem", "idea",
               "result", "caveat", "source_note")
BRIEF_FIELDS = ("id", "name", "title", "kind", "date", "org", "venue", "url", "track",
                "tags", "contrib", "problem", "idea", "result", "caveat", "builds_on",
                "verified", "audited", "source", "source_note")
DETAIL_LISTS = ("method", "experiment", "limits")
FILTER_KEYS = ("year", "from", "to", "track", "kind", "tag", "verified")
BOARD_KEYS = ("title", "subtitle", "tracks", "kinds", "stages", "heatmap", "sections")
SYNTH_KEYS = ("title", "trends_title", "lead", "trends", "open", "caveats")


class Report:
    def __init__(self):
        self.errors = []
        self.warnings = []

    def error(self, where, msg):
        self.errors.append("%s: %s" % (where, msg))

    def warn(self, where, msg):
        self.warnings.append("%s: %s" % (where, msg))


def rel(path):
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def is_text(v):
    return isinstance(v, str) and v.strip() != ""


def load_json(path, rep):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        rep.error(rel(path), "文件不存在")
    except UnicodeDecodeError:
        rep.error(rel(path), "不是 UTF-8 编码")
    except json.JSONDecodeError as e:
        rep.error(rel(path), "JSON 格式错误，第 %d 行第 %d 列：%s" % (e.lineno, e.colno, e.msg))
    return None


def is_color(v):
    return isinstance(v, str) and bool(COLOR_RE.match(v))


# ---------------------------------------------------------------- board.json

def check_board(b, rep):
    W = "board.json"
    if not isinstance(b, dict):
        rep.error(W, "顶层必须是 JSON 对象")
        return None
    for k in b:
        if k not in BOARD_KEYS:
            rep.warn(W, "未知字段 %r，会被忽略" % k)
    if not is_text(b.get("title")):
        rep.error(W, "title 不能为空")
    tracks = b.get("tracks")
    if not isinstance(tracks, list) or not tracks:
        rep.error(W, 'tracks 至少要有一个赛道，例如 {"key": "retrieval", "name": "检索增强", "color": "#2a8fa8"}')
        tracks = []
    keys = []
    for i, t in enumerate(tracks):
        w = "%s tracks[%d]" % (W, i)
        if not isinstance(t, dict):
            rep.error(w, "必须是对象")
            continue
        k = t.get("key")
        if not isinstance(k, str) or not ID_RE.match(k):
            rep.error(w, "key 只能用小写字母、数字和连字符")
        elif k in keys:
            rep.error(w, "key %r 重复" % k)
        else:
            keys.append(k)
        if not is_text(t.get("name")):
            rep.error(w, "name 不能为空")
        if not is_color(t.get("color")):
            rep.error(w, "color 必须是 #RRGGBB 格式")
    kinds = b.get("kinds", DEFAULT_KINDS)
    if not (isinstance(kinds, dict) and kinds and all(ID_RE.match(k) and is_text(v) for k, v in kinds.items())):
        rep.error(W, "kinds 必须是 {类型: 显示名} 对象，类型只能用小写字母、数字和连字符")
        kinds = DEFAULT_KINDS
    stages = b.get("stages") or []
    if not isinstance(stages, list):
        rep.error(W, "stages 必须是列表")
        stages = []
    for i, s in enumerate(stages):
        w = "%s stages[%d]" % (W, i)
        if not isinstance(s, dict) or not is_text(s.get("name")):
            rep.error(w, "每个阶段需要 name")
            continue
        for f in ("from", "to"):
            v = s.get(f)
            if v is not None and not (isinstance(v, str) and MONTH_RE.match(v)):
                rep.error(w, "%s 必须是 YYYY-MM 或 null" % f)
        if isinstance(s.get("from"), str) and isinstance(s.get("to"), str) and s["from"] > s["to"]:
            rep.error(w, "from 晚于 to")
        if s.get("color") is not None and not is_color(s.get("color")):
            rep.error(w, "color 必须是 #RRGGBB 格式")
    hm = b.get("heatmap") or {}
    if not isinstance(hm, dict):
        rep.error(W, "heatmap 必须是对象")
        hm = {}
    if hm.get("unit", "half") not in ("half", "year", "quarter"):
        rep.error(W, "heatmap.unit 只能是 half、year 或 quarter")
    if "from" in hm and not (isinstance(hm["from"], int) and 1900 < hm["from"] < 2200):
        rep.error(W, "heatmap.from 必须是年份数字，例如 2023")
    sections = dict(DEFAULT_SECTIONS)
    custom = b.get("sections") or {}
    if not isinstance(custom, dict):
        rep.error(W, "sections 必须是 {类型: [四个小节名]} 对象")
        custom = {}
    for k, v in custom.items():
        if isinstance(v, list) and len(v) == 4 and all(is_text(x) for x in v):
            sections[k] = v
        else:
            rep.error(W, "sections.%s 必须是四个小节名" % k)
    for k in kinds:
        sections.setdefault(k, DEFAULT_SECTIONS["paper"])
    return {
        "title": b.get("title") or "",
        "subtitle": b.get("subtitle") or "",
        "tracks": [t for t in tracks if isinstance(t, dict)],
        "kinds": kinds,
        "stages": [s for s in stages if isinstance(s, dict)],
        "heatmap": hm,
        "sections": sections,
    }


# ---------------------------------------------------------------- works/<id>.json

def check_work(path, w, board, rep):
    where = rel(path)
    if not isinstance(w, dict):
        rep.error(where, "顶层必须是 JSON 对象")
        return None
    for k in w:
        if k not in REQUIRED and k not in OPTIONAL:
            rep.warn(where, "未知字段 %r，会被忽略（检查是否拼错）" % k)
    wid = w.get("id")
    if not isinstance(wid, str) or not ID_RE.match(wid):
        rep.error(where, "id 只能用小写字母、数字和连字符")
        return None
    if path.stem != wid:
        rep.error(where, "文件名应为 %s.json" % wid)
    ok = True
    for k in REQUIRED:
        v = w.get(k)
        if v is None or (isinstance(v, str) and not v.strip()):
            rep.error(where, "缺少必填字段 %s" % k)
            ok = False
    for k in TEXT_FIELDS:
        v = w.get(k)
        if v is not None and not isinstance(v, str):
            rep.error(where, "%s 必须是字符串或 null" % k)
            ok = False
    tracks = {t.get("key") for t in board["tracks"]}
    if w.get("track") is not None and w.get("track") not in tracks:
        rep.error(where, "track %r 不在 board.json 的 tracks 里" % w.get("track"))
        ok = False
    if w.get("kind") is not None and w.get("kind") not in board["kinds"]:
        rep.error(where, "kind %r 不在 board.json 的 kinds 里" % w.get("kind"))
        ok = False
    d = w.get("date")
    if d is None:
        rep.warn(where, "没有 date，不会出现在时间线和热力表里")
    elif not (isinstance(d, str) and MONTH_RE.match(d)):
        rep.error(where, "date 必须是 YYYY-MM 或 null，当前是 %r" % (d,))
        ok = False
    u = w.get("url")
    if u is None:
        rep.warn(where, "没有 url，读者无法查原文")
    elif not (isinstance(u, str) and URL_RE.match(u)):
        rep.error(where, "url 必须以 http:// 或 https:// 开头")
        ok = False
    tags = w.get("tags", [])
    if not (isinstance(tags, list) and all(is_text(t) for t in tags)):
        rep.error(where, "tags 必须是字符串列表")
        ok = False
    elif not tags:
        rep.warn(where, "没有 tags，演化树里会归入“其他”")
    bo = w.get("builds_on", [])
    if not (isinstance(bo, list) and all(isinstance(x, str) for x in bo)):
        rep.error(where, "builds_on 必须是 id 列表")
        ok = False
    elif len(set(bo)) != len(bo):
        rep.error(where, "builds_on 有重复项")
        ok = False
    elif wid in bo:
        rep.error(where, "builds_on 不能包含自己")
        ok = False
    for k in ("verified", "audited"):
        if k in w and not isinstance(w[k], bool):
            rep.error(where, "%s 必须是 true 或 false" % k)
            ok = False
    src = w.get("source")
    if src is not None and src not in SOURCES:
        rep.error(where, "source 必须是 %s 之一" % "、".join(SOURCES))
        ok = False
    if w.get("verified") is True and src == "secondary":
        rep.warn(where, "只依据第三方报道却标了 verified=true，确认是否对照过一手来源")
    c = w.get("contrib")
    if isinstance(c, str) and len(c) > 80:
        rep.warn(where, "contrib 有 %d 字，建议 60 字以内，它会显示在思维导图节点上" % len(c))
    det = w.get("detail")
    if det is not None:
        if not isinstance(det, dict):
            rep.error(where, "detail 必须是对象")
            ok = False
        else:
            for k in det:
                if k != "background" and k not in DETAIL_LISTS:
                    rep.warn(where, "detail 里的未知字段 %r，会被忽略" % k)
            if det.get("background") is not None and not isinstance(det["background"], str):
                rep.error(where, "detail.background 必须是字符串")
                ok = False
            for k in DETAIL_LISTS:
                v = det.get(k)
                if v is not None and not (isinstance(v, list) and all(is_text(x) for x in v)):
                    rep.error(where, "detail.%s 必须是字符串列表" % k)
                    ok = False
            if not any(det.get(k) for k in ("background",) + DETAIL_LISTS):
                rep.warn(where, "detail 是空的")
    return w, ok


def refs(w):
    bo = w.get("builds_on")
    return [x for x in bo if isinstance(x, str)] if isinstance(bo, list) else []


def check_graph(works, rep):
    by = {w["id"]: w for w in works}
    for w in works:
        for p in refs(w):
            where = "works/%s.json" % w["id"]
            if p not in by:
                rep.error(where, "builds_on 引用了不存在的 %r" % p)
            elif p != w["id"] and all(isinstance(x.get("date"), str) for x in (w, by[p])) and by[p]["date"] > w["date"]:
                rep.warn(where, "builds_on 里的 %s（%s）比本条（%s）晚，确认日期或关系"
                         % (p, by[p]["date"], w["date"]))
    state = {}
    for start in by:
        if state.get(start):
            continue
        stack = [(start, iter(refs(by[start])))]
        path = [start]
        state[start] = 1
        while stack:
            node, it = stack[-1]
            nxt = next(it, None)
            if nxt is None:
                state[node] = 2
                stack.pop()
                path.pop()
            elif nxt in by and nxt != node:
                if state.get(nxt) == 1:
                    cyc = path[path.index(nxt):] + [nxt]
                    rep.error("works/%s.json" % node, "builds_on 形成了环：%s" % " → ".join(cyc))
                elif not state.get(nxt):
                    state[nxt] = 1
                    path.append(nxt)
                    stack.append((nxt, iter(refs(by[nxt]))))
    seen_url, seen_name = {}, {}
    for w in works:
        u = w.get("url") if isinstance(w.get("url"), str) else ""
        u = u.rstrip("/")
        # several product updates often share one help page, so only check other kinds
        if u and w.get("kind") != "product":
            if u in seen_url:
                rep.warn("works/%s.json" % w["id"], "url 与 %s 相同，确认是否重复收录" % seen_url[u])
            seen_url.setdefault(u, w["id"])
        n = w.get("name") if isinstance(w.get("name"), str) else ""
        n = n.strip().casefold()
        if n:
            if n in seen_name:
                rep.warn("works/%s.json" % w["id"], "name 与 %s 相同，确认是否重复收录" % seen_name[n])
            seen_name.setdefault(n, w["id"])


# ---------------------------------------------------------------- synthesis.json

def parse_filters(text, board, where, rep):
    filt = {}
    tracks = {t.get("key") for t in board["tracks"]}
    for part in text.split():
        k, sep, v = part.partition("=")
        vals = [x for x in v.split(",") if x]
        if not sep or not vals:
            rep.error(where, "无法解析条件 %r，格式是 key=值 或 key=值1,值2" % part)
            return None
        if k not in FILTER_KEYS:
            rep.error(where, "不支持的条件 %r，可用：%s" % (k, "、".join(FILTER_KEYS)))
            return None
        bad = []
        if k == "year":
            bad = [x for x in vals if not YEAR_RE.match(x)]
        elif k in ("from", "to"):
            bad = [x for x in vals if not MONTH_RE.match(x)] or vals[1:]
        elif k == "track":
            bad = [x for x in vals if x not in tracks]
        elif k == "kind":
            bad = [x for x in vals if x not in board["kinds"]]
        elif k == "verified":
            bad = [x for x in vals if x not in ("true", "false")] or vals[1:]
        if bad:
            rep.error(where, "条件 %s 的值 %s 不合法" % (k, ",".join(bad)))
            return None
        filt[k] = vals
    return filt


def matches(w, filt):
    d = w.get("date") or ""
    for k, vals in filt.items():
        if k == "year" and d[:4] not in vals:
            return False
        if k == "from" and (not d or d < vals[0]):
            return False
        if k == "to" and (not d or d > vals[0]):
            return False
        if k == "track" and w.get("track") not in vals:
            return False
        if k == "kind" and w.get("kind") not in vals:
            return False
        if k == "tag" and not set(w.get("tags") or []) & set(vals):
            return False
        if k == "verified" and bool(w.get("verified")) != (vals[0] == "true"):
            return False
    return True


def eval_token(expr, works, board, where, rep):
    name, _, rest = expr.strip().partition(" ")
    if name == "count":
        f = parse_filters(rest, board, where, rep)
        return "?" if f is None else str(sum(1 for w in works if matches(w, f)))
    if name == "share":
        part, sep, base = rest.partition("|")
        if not sep:
            rep.error(where, "share 要用 | 分开两组条件，例如 {{share track=a,b | year=2025}}")
            return "?"
        fp = parse_filters(part, board, where, rep)
        fb = parse_filters(base, board, where, rep)
        if fp is None or fb is None:
            return "?"
        pool = [w for w in works if matches(w, fb)]
        if not pool:
            rep.error(where, "{{%s}} 的总体是 0 项" % expr.strip())
            return "?"
        n = sum(1 for w in pool if matches(w, fp))
        return "%d%%（%d/%d）" % (int(n * 100.0 / len(pool) + 0.5), n, len(pool))
    rep.error(where, "不认识的统计 {{%s}}，只支持 count 和 share" % expr.strip())
    return "?"


def check_synthesis(s, works, board, rep):
    W = "synthesis.json"
    if s is None:
        return {}
    if not isinstance(s, dict):
        rep.error(W, "顶层必须是 JSON 对象")
        return {}
    for k in s:
        if k not in SYNTH_KEYS:
            rep.warn(W, "未知字段 %r，会被忽略" % k)
    ids = {w["id"] for w in works}

    def fix(text, where):
        if text is None:
            return None
        if not isinstance(text, str):
            rep.error(where, "必须是字符串")
            return ""
        for m in REF_RE.finditer(text):
            if m.group(1).strip() not in ids:
                rep.error(where, "[[%s]] 不在 works/ 里" % m.group(1))
        return TOKEN_RE.sub(lambda m: eval_token(m.group(1), works, board, where, rep), text)

    out = {"title": fix(s.get("title"), W + " title"),
           "trends_title": fix(s.get("trends_title"), W + " trends_title")}
    lead = s.get("lead")
    if lead:
        if isinstance(lead, dict) and is_text(lead.get("claim")):
            out["lead"] = {"claim": fix(lead["claim"], W + " lead.claim"),
                           "note": fix(lead.get("note"), W + " lead.note")}
        else:
            rep.error(W, "lead 需要 claim")
    tracks = {t.get("key") for t in board["tracks"]}
    trends = s.get("trends") or []
    if not isinstance(trends, list):
        rep.error(W, "trends 必须是列表")
        trends = []
    out["trends"] = []
    for i, t in enumerate(trends):
        w = "%s trends[%d]" % (W, i)
        if not isinstance(t, dict) or not is_text(t.get("title")):
            rep.error(w, "每条趋势需要 title")
            continue
        pts = t.get("points") or []
        if not isinstance(pts, list):
            rep.error(w, "points 必须是列表")
            pts = []
        item = {"title": fix(t["title"], w + ".title"),
                "summary": fix(t.get("summary"), w + ".summary"),
                "points": [fix(p, "%s.points[%d]" % (w, j)) for j, p in enumerate(pts)]}
        c = t.get("counter")
        if c:
            if isinstance(c, dict) and is_text(c.get("text")):
                item["counter"] = {"label": c.get("label") or "反证", "text": fix(c["text"], w + ".counter")}
            else:
                rep.error(w, "counter 需要 text")
        if t.get("color") is not None:
            if is_color(t["color"]):
                item["color"] = t["color"]
            else:
                rep.error(w, "color 必须是 #RRGGBB 格式")
        if t.get("track") is not None:
            if t["track"] in tracks:
                item["track"] = t["track"]
            else:
                rep.error(w, "track %r 不在 board.json 里" % t["track"])
        if not REF_RE.search(json.dumps(t, ensure_ascii=False)):
            rep.warn(w, "没有引用任何工作（[[id]]），读者无法核对这条趋势")
        out["trends"].append(item)
    out["open"] = []
    for i, o in enumerate(s.get("open") or []):
        w = "%s open[%d]" % (W, i)
        if isinstance(o, str) and o.strip():
            out["open"].append({"label": None, "text": fix(o, w)})
        elif isinstance(o, dict) and is_text(o.get("text")):
            out["open"].append({"label": fix(o.get("label"), w), "text": fix(o["text"], w)})
        else:
            rep.error(w, "需要是字符串或 {label, text}")
    out["caveats"] = []
    for i, c in enumerate(s.get("caveats") or []):
        if is_text(c):
            out["caveats"].append(fix(c, "%s caveats[%d]" % (W, i)))
        else:
            rep.error("%s caveats[%d]" % (W, i), "必须是非空字符串")
    return out


# ---------------------------------------------------------------- output

def write_js(path, var, obj):
    s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    s = s.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text("window.%s=%s;\n" % (var, s), encoding="utf-8")
    tmp.replace(path)


def export(board, works, synthesis):
    data = SITE / "data"
    data.mkdir(parents=True, exist_ok=True)
    brief, details = [], {}
    for w in sorted(works, key=lambda w: (w.get("date") or "9999-99", w["id"])):
        rec = {k: w.get(k) for k in BRIEF_FIELDS}
        rec["tags"] = w.get("tags") or []
        rec["builds_on"] = w.get("builds_on") or []
        rec["audited"] = bool(w.get("audited"))
        brief.append(rec)
        det = w.get("detail") or {}
        det = {k: det[k] for k in ("background",) + DETAIL_LISTS if det.get(k)}
        if det:
            details[w["id"]] = det
    out = dict(board)
    out["built"] = time.strftime("%Y-%m-%d %H:%M")
    out["sources"] = SOURCES
    write_js(data / "board.js", "BOARD", out)
    write_js(data / "works.js", "WORKS", brief)
    write_js(data / "details.js", "DETAILS", details)
    write_js(data / "synthesis.js", "SYNTHESIS", synthesis)
    stamp = time.strftime("%m%d%H%M%S")
    pat = re.compile(r'((?:src|href)="(?:assets|data)/[^"?#]+)(?:\?v=[^"]*)?"')
    for html in SITE.glob("*.html"):
        text = html.read_text(encoding="utf-8")
        new = pat.sub(lambda m: '%s?v=%s"' % (m.group(1), stamp), text)
        if new != text:
            html.write_text(new, encoding="utf-8")
    return len(details)


def print_list(title, items, limit=200):
    print("%s %d 条：" % (title, len(items)))
    for x in items[:limit]:
        print("  - " + x)
    if len(items) > limit:
        print("  … 还有 %d 条" % (len(items) - limit))


def main():
    ap = argparse.ArgumentParser(description="校验研究看板数据并导出到 site/data/")
    ap.add_argument("--strict", action="store_true", help="有警告也算失败")
    args = ap.parse_args()
    rep = Report()

    board = check_board(load_json(ROOT / "board.json", rep), rep)
    works, checked, drafts = [], [], 0
    if board is not None:
        wdir = ROOT / "works"
        if not wdir.is_dir():
            rep.error("works/", "目录不存在")
        else:
            for p in sorted(wdir.glob("*.json")):
                if p.name.startswith("_"):
                    drafts += 1
                    continue
                w = load_json(p, rep)
                res = check_work(p, w, board, rep) if w is not None else None
                if res is not None:
                    checked.append(res[0])  # still used for lineage checks, so all problems show at once
                    if res[1]:
                        works.append(res[0])
        ids = Counter(w["id"] for w in checked)
        for wid, n in ids.items():
            if n > 1:
                rep.error("works/", "id %r 出现在 %d 个文件里" % (wid, n))
        check_graph(checked, rep)
    synthesis = {}
    sp = ROOT / "synthesis.json"
    if board is not None and sp.exists():
        synthesis = check_synthesis(load_json(sp, rep), works, board, rep)

    if rep.warnings:
        print_list("警告", rep.warnings)
    failed = bool(rep.errors) or (args.strict and bool(rep.warnings))
    if failed:
        if rep.errors:
            print_list("错误", rep.errors)
        print("构建失败，site/data/ 没有更新。")
        return 1

    n_detail = export(board, works, synthesis)
    by_track = Counter(w["track"] for w in works)
    verified = sum(1 for w in works if w.get("verified"))
    edges = sum(len(w.get("builds_on") or []) for w in works)
    print("工作 %d 项：已核实 %d，未核实 %d，有详细介绍 %d%s"
          % (len(works), verified, len(works) - verified, n_detail,
             "（另有 %d 个草稿未计入）" % drafts if drafts else ""))
    print("赛道：" + " · ".join("%s %d" % (t["name"], by_track.get(t["key"], 0)) for t in board["tracks"]))
    print("继承关系 %d 条；趋势 %d 条" % (edges, len(synthesis.get("trends") or [])))
    print("已写入 %s/。直接打开 %s，或运行：python3 -m http.server 8000 --bind 127.0.0.1 -d \"%s\""
          % (rel(SITE / "data"), SITE / "index.html", SITE))
    return 0


if __name__ == "__main__":
    sys.exit(main())
