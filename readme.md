# koishi-plugin-chatluna-regex-middleware

ChatLuna 世界书与预设管理插件。复用 ChatLuna 原生的 `lore_books` / `authors_note` 注入管线，因此 token 限制、插入位置、提示词模板全部交给 ChatLuna 处理。

**已从正则中间件重制**：移除正则规则功能（QQ / OneBot 不兼容），只保留世界书与预设。包名沿用 `koishi-plugin-chatluna-regex-middleware`，控制台路径为 `/lorebook`。

## 安装

```bash
npm install koishi-plugin-chatluna-regex-middleware
```

依赖：`koishi ^4.18.10`、`koishi-plugin-chatluna ^1.4.0`；控制台页面需要 `@koishijs/plugin-console ^5.16.0`。

## 配置

```yaml
plugins:
  chatluna-regex-middleware:
    enabled: true
    dataFile: ./data/chatluna-lorebook/data.json
    injectLoreBooks: true
    injectAuthorsNote: true
    scanDepth: 12
    sanitizeForOneBot: true
    logLevel: normal
```

| 配置项 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | true | 启用插件 |
| `dataFile` | `./data/chatluna-lorebook/data.json` | 数据文件 |
| `injectLoreBooks` | true | 通过 `lore_books` 管线注入命中的世界书 |
| `injectAuthorsNote` | true | 注入激活预设的作者注记 |
| `scanDepth` | 12 | 关键词扫描的历史消息深度，0 表示全部 |
| `recursiveScan` | false | 命中内容里含其他关键词时继续触发 |
| `maxRecursionDepth` | 2 | 嵌套扫描最大层数 |
| `matchWholeWord` | false | 关键词按完整词匹配 |
| `sanitizeForOneBot` | true | 注入前清洗正文，只保留 OneBot / QQ 可渲染的纯文字 |
| `logLevel` | normal | 日志详细程度：`quiet` 静默 / `normal` 每轮结果 / `verbose` 全链路细节 |
| `debug` | false | 额外输出命中条目名 |

## 控制台

访问 `/lorebook`，分三个页签：

- **世界书**：条目增删改查、启用/停用、排序、关键词搜索、导入导出。表格显示酒馆条目的 `comment` 备注。
- **预设管理**：预设正文与作者注记的存取、应用/取消激活预设。应用预设后只注入该预设绑定的世界书，未应用时注入全部启用条目。
  - 「预设去重」按名称+正文+作者注记+绑定世界书识别完全相同的条目，只保留最新一条；「清空全部预设」可一次清掉早期误导入的空壳。
  - 绑定世界书支持条目 id 或酒馆 `comment`/条目名，导入后 id 变化也不会失联。
  - 酒馆预设文件里捆绑的正则会记录条数供查看，**不会执行**（QQ / OneBot 不兼容正则）；同一文件里若带世界书则自动绑定到预设。
- **运行设置**：上述配置项的可视化编辑。

## 导入格式

支持以下 JSON 结构，导入时会自动识别：

- 本插件导出格式：`{ "worldInfo": [...], "presets": [...], "activePresetId": "..." }`
- **SillyTavern / 酒馆世界书**：顶层 `entries` 对象或数组，例如
  ```json
  {
    "name": "示例世界书",
    "entries": {
      "0": {
        "uid": 0,
        "key": ["森林", "冒险"],
        "keysecondary": [],
        "comment": "备注名",
        "content": "正文……",
        "constant": true,
        "disable": false,
        "order": 100,
        "position": 0,
        "scanDepth": 4,
        "caseSensitive": false
      }
    }
  }
  ```
  兼容字段映射：`key` + `keysecondary` → 触发词；`content`/`text` → 正文；`disable` → 启用状态；`order` → 顺序；`position` 数字（0/1/2/4）→ 插入位置；`comment` → 备注与条目 id；`probability` / `useProbability` → 概率触发；`matchWholeWords` → 条目级完整词匹配。
- 其他常见别名：`world_info`、`loreBooks`。
- **SillyTavern / Tavo 预设文件**（`_适配预设.json` 之类）：顶层 `prompts` 是几百个提示词块，`prompt_order` 决定哪些启用与注入顺序。插件会识别这种结构，把启用块的 `content` 按酒馆顺序合并成 **一个** 预设方案（以文件名命名），导入后**自动应用**。不会再拆出几百条空壳预设。

> 注意：预设方案列表里的「启用/停用」只是标记，**只有点「应用」的预设才会生效**。误导入产生大量空壳时，可用预设页的「清空全部预设」一次性清掉（不影响世界书条目，建议先导出全部数据备份）。

导入时若 id 冲突会自动追加时间戳后缀，不会覆盖已有条目。

## OneBot 正文清洗

酒馆世界书常含 Markdown、HTML、CQ 码、`{{...}}` 宏等标记，这些会干扰模型、也会让模型在回复里模仿出 QQ 渲染不了的格式。开启 `sanitizeForOneBot` 后，注入前会把这些标记剥离、只保留纯文字正文：

- CQ 码 `[CQ:...]`
- 花括号宏（`{{user}}` → 用户，`{{char}}` → 角色，其余剥离）
- HTML 标签、`<START>` / `[INST]` 等提示词标记
- Markdown 标题、列表、引用、加粗/斜体/删除线、代码围栏、表格线、图片与链接
- 多余空白与换行归一

清洗发生在关键词匹配之前，扫描与注入用的都是纯正文。关闭该开关则保留原文。

## 让 chatluna-character（伪装插件）也读世界书

`chatluna-character` 的对话**不触发**本插件监听的 `chatluna/before-chat`，也不走 ChatLuna 主插件的 `lore_books` 注入管线，所以主对话那边注入的世界书对伪装角色不生效。为此本插件向 ChatLuna 的 `promptRenderer` 注册了几个模板函数，让 character 预设能自己把世界书渲染进 prompt。

**用法**：打开 chatluna-character 的预设（`system` 或 `input` 都可以），在你想要的位置插入占位符，例如：

```yaml
input: |
  # 相关设定
  {lorebook()}

  # 最近消息
  {history_new}
  ...
```

可用函数（等价，`{lorebook()}` 最常用）：

| 函数 | 返回内容 |
| --- | --- |
| `{lorebook()}` / `{lore_books()}` / `{world_info()}` / `{worldbook()}` | 按当前会话文本做关键词匹配后命中的世界书正文，多条目用空行拼接；激活预设正文作为常驻条目排最前 |
| `{lorebook_preset()}` | 当前激活预设的正文（常驻设定），不做关键词匹配 |
| `{lorebook_authors_note()}` | 当前激活预设的作者注记 |

要点：

- 匹配规则与 ChatLuna 主对话完全一致（关键词、常驻、概率、嵌套、激活预设绑定范围、`sanitizeForOneBot` 清洗）。
- 函数从 `configurable.session` 取当前消息文本，character 渲染时传入的正是会话对象，无需额外配置。
- 开关「运行设置 → character 世界书桥接」（`characterBridge`，默认开）。关闭后这些函数返回空字符串。
- 本插件不改动 character 源码；升级 character 不影响这里的函数。
- 这些函数注册在全局 `promptRenderer` 上，任何用 ChatLuna 模板渲染的预设都能调用，不限于 character。

## 日志与生效诊断

所有日志统一带 `[lorebook]` 前缀，用 `logLevel` 控制详细程度（改动即时生效，无需重启）：

| 级别 | 输出内容 |
| --- | --- |
| `quiet` | 只有警告与异常 |
| `normal` | 插件加载、就绪摘要、每轮对话触发与注入结果、所有跳过原因 |
| `verbose` | 追加：消息文本预览、条目筛选数量、清洗前后字数、扫描文本、逐条关键词/概率判定、`lore_books` 注入内容预览、作者注记 |

**判断有没有生效，按这个顺序看：**

1. 启动日志里有没有 `[lorebook] 插件已加载 v2.0.4` 和 `[lorebook] 已挂载 chatluna/before-chat 监听`。**没有 = 加载的不是这个版本**（常见于 alias / invalid 残包），日志功能都不会出现。
2. 就绪日志里的世界书条数、激活预设、`contextManager=可用`。条数为 0 或 contextManager 不可用都会明确告警。
3. 发一条消息，看 `[lorebook] 收到对话 | cid=...`。**没有这条 = `chatluna/before-chat` 没触发**，属于 ChatLuna 侧事件链问题。
4. 看结尾是 `注入完成 | 世界书 N 条` 还是 `跳过: ...` / `本轮无注入: ...`，跳过原因会直接写出来（无条目、未命中关键词、无 contextManager 等）。
5. 浏览器访问 `/lorebook/diagnose` 可拿到运行时 JSON 快照：版本、配置、条目/预设数、累计对话与注入次数、character 桥接状态（`chatluna.characterBridge` / `promptRenderer`）、最近一次跳过原因/异常，以及自动生成的排查提示 `hints`。
6. character 场景：触发伪装角色回复时，日志会出现 `[lorebook] [character] 渲染 {lorebook()} → N 条 / M 字`。有这条就说明函数被 character 预设成功调用。

控制台「运行设置 → 生效情况」每 5 秒刷新一次对话/注入次数，可以边聊天边看数字有没有涨。

## 说明

- 关键词按**字面文本**匹配，不使用正则表达式。
- ChatLuna 原生 `lore_books` 有 `tokenLimit` 上限，过长的单条世界书可能被跳过，请拆分条目。酒馆预设合并后正文可能上万字，如遇注入被截断，可先关掉部分提示词块再导出，或在导入后编辑预设精简正文。
- 本插件不改动 ChatLuna 的运行实例数据，所有配置与内容都在自己的数据文件里。
