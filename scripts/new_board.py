#!/usr/bin/env python3
"""Create a research board project from the skill template.

Examples:
  python3 new_board.py ~/boards/agent-memory --title "Agent 记忆研究看板" \
      --tracks "retrieval=检索增强,system=记忆系统,benchmark=评测基准"
  python3 new_board.py /tmp/rb-demo --example

The new directory gets board.json, synthesis.json, works/, build.py and site/.
It is self-contained: later builds only need `python3 <dir>/build.py`.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
TEMPLATE = SKILL / "assets" / "template"
EXAMPLE = SKILL / "assets" / "example"
PALETTE = ["#2a8fa8", "#2e9e5b", "#c98a14", "#c0392b", "#7a5ea8", "#3b6fd0",
           "#c2410c", "#d1478b", "#8a6d3b", "#555d66", "#0f766e", "#6d28d9"]
KEY_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def parse_tracks(spec):
    tracks = []
    for i, part in enumerate(x.strip() for x in spec.split(",") if x.strip()):
        key, sep, name = part.partition("=")
        key, name = key.strip(), name.strip()
        if not sep or not key or not name:
            raise SystemExit("--tracks 的格式是 key=名称,key=名称，出错的部分：%r" % part)
        if not KEY_RE.match(key):
            raise SystemExit("赛道 key %r 只能用小写字母、数字和连字符" % key)
        if any(t["key"] == key for t in tracks):
            raise SystemExit("赛道 key %r 重复" % key)
        tracks.append({"key": key, "name": name, "color": PALETTE[i % len(PALETTE)]})
    return tracks


def main():
    ap = argparse.ArgumentParser(description="从模板新建一个研究看板目录")
    ap.add_argument("dest", help="新看板的目录，必须不存在或为空")
    ap.add_argument("--title", help="看板标题")
    ap.add_argument("--subtitle", default=None, help="副标题，可选")
    ap.add_argument("--tracks", help='赛道，例如 "retrieval=检索增强,system=记忆系统"')
    ap.add_argument("--example", action="store_true", help="放入示例数据，用来预览页面效果")
    args = ap.parse_args()

    dest = Path(args.dest).expanduser().resolve()
    if dest.exists() and (not dest.is_dir() or any(dest.iterdir())):
        raise SystemExit("%s 已存在且不是空目录，换一个目录或先清空" % dest)
    if not args.example and not args.title:
        raise SystemExit("需要 --title（或用 --example 生成示例看板）")
    tracks = parse_tracks(args.tracks) if args.tracks else None

    shutil.copytree(str(TEMPLATE), str(dest), dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store"))
    (dest / "works").mkdir(exist_ok=True)
    if args.example:
        shutil.copy2(str(EXAMPLE / "board.json"), str(dest / "board.json"))
        shutil.copy2(str(EXAMPLE / "synthesis.json"), str(dest / "synthesis.json"))
        for p in sorted((EXAMPLE / "works").glob("*.json")):
            shutil.copy2(str(p), str(dest / "works" / p.name))

    board_path = dest / "board.json"
    board = json.loads(board_path.read_text(encoding="utf-8"))
    if args.title:
        board["title"] = args.title
    if args.subtitle is not None:
        board["subtitle"] = args.subtitle
    if tracks:
        board["tracks"] = tracks
    board_path.write_text(json.dumps(board, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("已创建 %s" % dest, flush=True)
    if board.get("tracks"):
        result = subprocess.run([sys.executable, str(dest / "build.py")])
        if result.returncode != 0:
            return result.returncode
    else:
        print("board.json 里还没有赛道：补上 tracks 后运行 python3 %s" % (dest / "build.py"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
