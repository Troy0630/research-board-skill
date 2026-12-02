---
name: research-board
description: "Build or update a static research-board website from a survey of papers, benchmarks, or products. Each work is one JSON record; a build script validates the records and renders a mind map, swimlane timeline, evolution tree, detail drawer, and trends page. Use when the user wants to collect works on a topic and publish them as an interactive HTML dashboard (研究看板, 把调研做成网页), or to add works to or rebuild such a board. Not for explaining a single paper or making slides."
---

# Research Board

把一个主题的调研做成静态网站。每项工作写成一条 `works/<id>.json`，`build.py` 校验后导出到 `site/data/`。页面上的思维导图、泳道时间线、演化树、详情栏和发展趋势页都由记录里的 `track`、`date`、`tags`、`builds_on` 算出来，正常使用不需要改前端代码。

## 新建看板

```bash
python3 <skill>/scripts/new_board.py <目录> --title "标题" --tracks "key=名称,key=名称"
python3 <skill>/scripts/new_board.py /tmp/rb-demo --example   # 12 条示例数据，用来先看效果
```

`<skill>` 是本文件所在的目录。目标目录必须不存在或为空。新目录自带 `build.py`，之后运行 `python3 <目录>/build.py` 即可，不再依赖本 skill。

写条目或趋势页之前，先读 [references/schema.md](references/schema.md)，里面有全部字段、文件格式和统计写法。

## 流程

1. 和用户确认范围：主题边界、时间范围、收录哪些类型（论文、基准、产品等）、大致条目数、赛道怎么分。赛道 5 到 10 个，互不重叠，每项工作只归一个赛道，交叉主题放进 `tags`。
2. 先列候选清单（名称和链接），去重后再逐项精读。
3. 每读完一项就写 `works/<id>.json`，长任务中断后可以接着做。没写完的条目用 `_` 开头的文件名，构建时会跳过。
4. 第二轮核对：回到原文，逐项对照日期、机构和数字，改正后设置 `verified`；复查过的条目设 `audited: true`。
5. 运行 `python3 build.py`。错误必须全部修掉；警告逐条看，确认是有意为之才保留。
6. 基于已收录的条目写 `synthesis.json`（趋势页），再构建一次。
7. 打开页面检查：直接打开 `site/index.html`，或运行 `python3 -m http.server 8000 --bind 127.0.0.1 -d <目录>/site`。看思维导图、时间线和趋势页是否符合预期。要用 `--bind 0.0.0.0` 在局域网共享之前，先征得用户同意。

## 内容规则

看板可不可信取决于这些规则：

- 只写读到的内容，不凭记忆补。`source` 写依据的来源级别；`source_note` 写清读的是哪个版本、读了哪些章节、哪些没读到或没取到。
- 数字必须能在来源里找到，并带上数据集、模型、设置等条件。分清绝对点数和相对提升；作者自定义的指标要注明。
- 一手来源里没找到的事实（日期、机构、数字），`verified` 设为 false，并在 `caveat` 写明缺什么。
- `date` 用首次公开的月份（arXiv v1、官方发布日期），不用会议日期。查不到就写 null，并在 `caveat` 说明。
- `builds_on` 只放来源里明确作为方法基础、主要对比基线，或被批评、复测的更早工作，而且这项工作已经收录在看板里。只在相关工作里顺带提到的、只用作评测数据集的都不算。思维导图和谱系都由它生成，宁缺勿滥。
- `contrib` 一句话，60 字以内，会显示在思维导图节点上。`caveat` 写读者引用这一条时最需要知道的限制，例如作者自评、样本小、只读了摘要。
- 产品条目优先用官方文档和发布说明。只有第三方报道时，`source` 写 `secondary`，`verified` 设为 false。

## 趋势页

- 每条趋势至少引用两项工作（`[[id]]`），并尽量写一条反证或保留意见（`counter`）。
- 涉及收录数量的数字用 `{{count ...}}` 或 `{{share ...}}`，由构建脚本从数据计算，不要手填。
- 结论只基于看板收录的条目。在 `caveats` 里写清：收录量不等于领域全量，近期结论多来自新作，各论文的设置不同、数字不能横向比较。

## 条目较多时

几十到几百项时分批做，每批结束跑一次 `build.py`。如果用户同意用多个 agent 并行，就按条目分工：每个 agent 只写自己负责的 `works/<id>.json`，`board.json` 和 `synthesis.json` 只由一个 agent 修改。

## 修改页面

前端是 `site/assets/` 下的原生 JS 和 CSS，没有外部依赖。赛道、阶段和热力表都在 `board.json` 里配置，改完重新构建即可。只有用户要求改交互或样式时才改前端代码。
