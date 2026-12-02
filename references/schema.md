# 看板数据格式

```
<board>/
  board.json         看板设置
  works/<id>.json    每项工作一条记录；文件名以 _ 开头的是草稿，构建时跳过
  synthesis.json     趋势页文字
  build.py           校验并导出
  site/              静态网站；site/data/ 由 build.py 生成，不要手改
```

完整示例在本 skill 的 `assets/example/`：`works/zep.json` 读了全文、带 `detail`；`works/rag.json` 只读了摘要。

## board.json

| 字段 | 说明 |
|---|---|
| `title` | 看板标题，必填 |
| `subtitle` | 副标题，可选 |
| `tracks` | 赛道列表，按显示顺序：`{"key": "retrieval", "name": "检索增强", "color": "#2a8fa8", "desc": "悬停说明，可选"}`。key 只用小写字母、数字和连字符 |
| `kinds` | 工作类型 `{key: 显示名}`，默认 paper、benchmark、survey、system、product、report |
| `stages` | 可选，时间线顶部的阶段带：`{"name": "奠基", "from": "2023-03", "to": "2023-12", "color": "#e6f5ea", "note": "悬停说明"}`；`from` 或 `to` 为 null 表示不设边界。页面会标注“阶段为示意” |
| `heatmap` | 趋势页热力表：`{"from": 2023, "unit": "half"}`，`unit` 为 `half`、`year` 或 `quarter`。省略时自动选择 |
| `sections` | 可选，覆盖详情栏四个小节的标题，例如 `{"paper": ["背景与动机", "具体做法", "实验与结果", "局限与讨论"]}` |

## works/&lt;id&gt;.json

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 小写字母、数字、连字符，必须和文件名一致 |
| `name` | 是 | 简称，显示在节点上 |
| `title` | | 原文标题 |
| `kind` | 是 | `board.json` 里 `kinds` 的一个 key |
| `date` | | 首次公开的月份 `YYYY-MM`；查不到写 null |
| `org` | | 机构，多个用顿号分隔，用于机构筛选；来源里没写就写 null |
| `venue` | | 发表场合，如 `NeurIPS 2024`；没有就写 null |
| `url` | | 原文链接，必须是 http 或 https |
| `track` | 是 | 一个赛道 key |
| `tags` | | 3 到 5 个标签；第一个标签决定演化树里的分组 |
| `contrib` | 是 | 核心贡献，一句话，60 字以内 |
| `problem` | 是 | 要解决的问题 |
| `idea` | 是 | 核心做法 |
| `result` | | 关键结果，带数字和条件 |
| `caveat` | | 读的时候注意：限制、口径、没核实的部分 |
| `builds_on` | | 直接继承、作为主要基线对比、或批评复测的更早工作的 id 列表（规则见 SKILL.md） |
| `source` | 是 | `fulltext` 读了全文，`abstract` 只读了摘要，`official` 官方页面，`secondary` 第三方报道 |
| `source_note` | 是 | 读了什么：版本、章节、哪些没读到或没取到 |
| `verified` | 是 | 日期、机构和数字都已在一手来源里逐项找到时为 true |
| `audited` | | 第二轮复查过为 true |
| `detail` | | 详细介绍，见下 |

`detail` 只在读了全文或完整官方页面时写，四部分都写具体内容，不要复述摘要：

```json
"detail": {
  "background": "背景与动机，一段话",
  "method": ["具体做法，一条一个要点"],
  "experiment": ["实验设置和结果，带数字和条件"],
  "limits": ["局限，包括作者承认的和读出来的"]
}
```

四个小节在详情栏里的标题随 `kind` 变化，例如 benchmark 显示“数据与评测设计”“评测结果与发现”。

## synthesis.json

```json
{
  "title": "发展趋势",
  "lead": {"claim": "一句话总结论", "note": "支撑这句话的数字，可用加粗和统计"},
  "trends": [
    {
      "title": "趋势标题",
      "summary": "一句话说明",
      "points": ["证据，引用工作：[[memgpt]]，或换显示文字：[[memgpt|这篇]]"],
      "counter": {"label": "反证", "text": "反例或保留意见"},
      "track": "memory"
    }
  ],
  "trends_title": "可选，默认是“N 个趋势”",
  "open": [{"label": "还没解决的问题", "text": "说明"}],
  "caveats": ["口径说明；页面会自动补上收录量和未核实数量"]
}
```

`track` 决定趋势卡片的颜色，也可以直接写 `"color": "#RRGGBB"`。

所有文字字段都支持：

- `[[id]]` 或 `[[id|显示文字]]`：链接到一项工作，点击打开详情。id 不存在时构建报错。
- `**文字**`：加粗。
- `{{count 条件}}`：符合条件的条目数。
- `{{share 条件 | 总体条件}}`：占比，输出形如 `49%（69/140）`。总体条件可以留空，表示全部条目。

条件之间用空格分开，每个写成 `key=值` 或 `key=值1,值2`（多个值之间是“或”）：

| key | 含义 |
|---|---|
| `year` | 年份，如 `year=2025` |
| `from`、`to` | 月份范围，包含端点，如 `from=2025-06 to=2025-12` |
| `track` | 赛道 key |
| `kind` | 类型 key |
| `tag` | 含某个标签 |
| `verified` | `true` 或 `false` |

例：`{{share track=benchmark,safety | year=2026}}` 表示 2026 年收录的条目里，评测和安全两个赛道所占的比例。
