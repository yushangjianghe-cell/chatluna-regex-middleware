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
| `debug` | false | 输出命中条目与数量的调试日志 |

## 控制台

访问 `/lorebook`，分三个页签：

- **世界书**：条目增删改查、启用/停用、排序、关键词搜索、导入导出。表格显示酒馆条目的 `comment` 备注。
- **预设管理**：预设正文与作者注记的存取、应用/取消激活预设。应用预设后只注入该预设绑定的世界书，未应用时注入全部启用条目。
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
- 其他常见别名：`world_info`、`loreBooks`、`prompts`。

导入时若 id 冲突会自动追加时间戳后缀，不会覆盖已有条目。

## OneBot 正文清洗

酒馆世界书常含 Markdown、HTML、CQ 码、`{{...}}` 宏等标记，这些会干扰模型、也会让模型在回复里模仿出 QQ 渲染不了的格式。开启 `sanitizeForOneBot` 后，注入前会把这些标记剥离、只保留纯文字正文：

- CQ 码 `[CQ:...]`
- 花括号宏（`{{user}}` → 用户，`{{char}}` → 角色，其余剥离）
- HTML 标签、`<START>` / `[INST]` 等提示词标记
- Markdown 标题、列表、引用、加粗/斜体/删除线、代码围栏、表格线、图片与链接
- 多余空白与换行归一

清洗发生在关键词匹配之前，扫描与注入用的都是纯正文。关闭该开关则保留原文。

## 说明

- 关键词按**字面文本**匹配，不使用正则表达式。
- ChatLuna 原生 `lore_books` 有 `tokenLimit` 上限，过长的单条世界书可能被跳过，请拆分条目。
- 本插件不改动 ChatLuna 的运行实例数据，所有配置与内容都在自己的数据文件里。
