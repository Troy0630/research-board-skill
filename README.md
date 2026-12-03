# Research Board

一个用于 Codex 的 research-board skill，把论文、基准、系统或产品调研整理成可发布的静态研究看板。

每项工作对应一条 JSON 记录。读者可以切换思维导图、泳道时间线和演化树，点开工作查看实验细节，也可以从趋势页回到支持某项结论的原文。

[安装到 Codex](#安装到-codex) · [新建看板](#新建看板) · [本地预览 RSI 示例](#本地预览-rsi-示例)

## 递归自我改进（RSI）研究看板

当 AI 改出一个得分更高的后代，这个后代也更会改进下一代吗？这份递归自我改进（Recursive Self-Improvement）调研收录了截至 **2026 年 12 月 2 日** 的 **43 项代表性工作**。在部分编码任务上，给新旧改进器同一份程序，新改进器已经能改出通过率更高的后代。这种优势能否跨任务迁移、持续多代，并缩短整个 AI 研发周期，仍是开放问题。[示例说明](examples/rsi/README.md) · [一手来源索引](examples/rsi/SOURCES.md)

![RSI 思维导图展示六条研究路线，其中 ADAS 分支展开到 Gödel Agent 和 SICA](assets/rsi-mindmap.png)

思维导图按六条路线组织工作。图中展开了自博弈与自生成数据、智能体程序与自修改两个分支。沿 ADAS 展开，可以看到 Gödel Agent 和 SICA 分别改动了智能体的哪一部分。

### 三组实验怎样检验自我改进

| 研究问题 | 实验与结果 | 一手证据 |
| --- | --- | --- |
| 负责改程序的模型能变强吗？ | **Evo²** 固定起始程序、搜索流程和执行模型，只替换负责修改的模型。训练后，它改出的程序在 Polyglot 上的单次通过率从 **61.8% 升至 78.0%**（p=0.001）。在 SWE-bench Verified 上，解题率从 46.0% 升至 51.0%，统计证据较弱（p=0.086）。 | [Evo² 表 5](https://arxiv.org/html/2610.13025v1#S4.T5) |
| 后代接手研发后，改进效率怎样？ | **AIDE²** 让演化出的研究智能体与人工开发的智能体从同一起点各运行三次，每次 50 步。两组终点平均得分分别为 **0.780 和 0.782**。新智能体能接手下一轮，三次运行仍难以判断哪组改进得更快。 | [AIDE² 图 7](https://arxiv.org/html/2609.26457v1#S3.SS6) |
| 在原任务上积累的经验，换个任务还管用吗？ | **RecurSciBench** 冻结四套系统产生的 24 个演化状态，在 20 项留出的科研建模任务上与各自的初始版本比较。**12 个状态的总体增益为负**，每个状态都在至少 8 项任务上退步。 | [RecurSciBench 第 5.2 节](https://arxiv.org/html/2611.32508v1#S5.SS2) |

![RSI 趋势页按半年统计收录量，并在改进器对照实验下列出多代收益收窄的结果](assets/rsi-trends.png)

趋势页汇总了六项发现。第一张卡片把新旧改进器的对照实验和多轮结果放在一起，读者可以追问早期优势到了第五轮还剩多少。上方热力图统计各路线每半年收录的工作数。

<details>
<summary>查看泳道时间线和演化树的实图</summary>

![RSI 泳道时间线聚焦 2023 至 2026 年，六条路线并列，日期待核的 RSI-Env 单独列出](assets/rsi-timeline.png)

时间线按首次公开月份排布。全看板的 **29 条连线**都有原文依据，分别表示方法继承、主要对照或直接复测。RSI-Env 的首次公开月份待核，列在图底部。

![RSI 演化树选中 Darwin Gödel Machine，右侧打开贡献、实验结果和局限的详情栏](assets/rsi-tree.png)

这里筛选了智能体与改进器两条路线。选中 Darwin Gödel Machine 后，右侧详情区分了用于搜索的题目子集和用于复测的完整基准，也解释了为什么 80 次迭代会分布在多个分支上。

</details>

43 项工作中，40 项的日期、机构和列示数字已据一手材料核实。其余 3 项在详情中标出了待核字段。[核验标记说明](examples/rsi/README.md#核验标记)

### 本地预览 RSI 示例

下载仓库后，直接用浏览器打开 `examples/rsi/site/index.html` 即可离线浏览。要更新数据并通过本地服务预览，在仓库根目录运行以下命令，再访问 `http://127.0.0.1:8000/`。

```bash
python3 examples/rsi/build.py
python3 -m http.server 8000 --bind 127.0.0.1 -d examples/rsi/site
```

想从更小的数据集入手，也可以查看[世界模型示例](examples/world-models/)。

## 安装到 Codex

将这个仓库目录复制到 Codex skills 目录，并保留目录名 `research-board`。

```bash
git clone https://github.com/Troy0630/research-board-skill.git \
  ~/.codex/skills/research-board
```

安装后，在 Codex 中使用 `$research-board` 调用这个 skill。

## 新建看板

```bash
python3 scripts/new_board.py /tmp/my-board \
  --title "我的研究看板" \
  --tracks "retrieval=检索增强,memory=记忆系统,eval=评测与分析"
```

也可以载入内置的 12 条示例记录。

```bash
python3 scripts/new_board.py /tmp/rb-demo --example
```

录入条目后，运行看板自带的构建脚本。

```bash
python3 /tmp/my-board/build.py
```

然后打开 `/tmp/my-board/site/index.html`，或在 `site/` 目录启动一个本地 HTTP 服务。

## 看板目录结构

```text
my-board/
├── board.json
├── works/
│   └── <id>.json
├── synthesis.json
├── build.py
└── site/
```

完整字段说明见 [`references/schema.md`](references/schema.md)。`site/data/` 是构建产物，由 `build.py` 自动生成。

## 数据规则

每个工作写成 `works/<id>.json`。条目应记录来源、来源版本、核验状态和必要的限制说明。数字需要带上数据集、模型和实验设置等条件，趋势页只引用当前看板已经收录的工作。

## 许可证

本项目使用 MIT License，详见 [`LICENSE`](LICENSE)。
