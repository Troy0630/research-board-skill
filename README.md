# Research Board

一个用于 Codex 的 research-board skill，把论文、基准、系统或产品调研整理成可发布的静态研究看板。

看板由一组 JSON 记录驱动，构建脚本会生成：

- 思维导图
- 泳道时间线
- 工作演化树
- 可筛选的详情栏
- 趋势与热力图页面

## 安装到 Codex

将这个仓库目录复制到 Codex skills 目录，并保留目录名 `research-board`。

```bash
git clone https://github.com/<your-account>/research-board.git \
  ~/.codex/skills/research-board
```

安装后，在 Codex 中使用 `$research-board` 调用这个 skill。

## 新建看板

```bash
python3 scripts/new_board.py /tmp/my-board \
  --title "我的研究看板" \
  --tracks "retrieval=检索增强,memory=记忆系统,eval=评测与分析"
```

生成示例看板：

```bash
python3 scripts/new_board.py /tmp/rb-demo --example
```

在看板目录中运行构建：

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
