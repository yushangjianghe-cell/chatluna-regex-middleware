import type { Logger } from 'koishi'
import type { Config, WorldInfoEntry } from './types'
import type { LoreBookStorage } from './storage'
import { containsKeyword, prepareBody } from './lorebook'
import { preview, type LogSink } from './diagnostics'

/**
 * 给 chatluna-character（伪装插件）提供世界书。
 *
 * character 的对话不触发本插件监听的 `chatluna/before-chat`，也不走
 * ChatLuna 主插件的 lore_books 注入管线；它的预设（system/input）是
 * 通过 `ctx.chatluna.promptRenderer.renderTemplate()` 渲染的，支持
 * `{long_memory('guild')}` 这类函数调用。
 *
 * 因此我们在这里注册若干自定义函数，让 character 预设可以直接写
 * `{lorebook()}` / `{world_info()}` 来把命中的世界书正文渲染进提示词：
 *   - lorebook() / lore_books() / world_info() / worldbook()：命中条目正文
 *   - lorebook_preset()：当前激活预设的正文（常驻设定）
 *   - lorebook_authors_note()：当前激活预设的作者注记
 *   - lorebook_entries('关键词', 深度)：更细粒度控制（可选）
 *
 * 函数拿到 configurable.session（character 传的是 { session }），
 * 从 session 里取当前消息与会话标识用于关键词匹配和日志。
 */

interface FunctionArgs {
  args: string[]
  variables: Record<string, any>
  configurable: Record<string, any>
}

/** 从 session 里尽力提取用于关键词扫描的文本。 */
function scanTextFromSession(session: any): string {
  if (!session) return ''
  const parts: string[] = []
  if (typeof session.content === 'string') parts.push(session.content)
  const elements = session.elements
  if (Array.isArray(elements)) {
    for (const el of elements) {
      if (el?.type === 'text' && typeof el.attrs?.content === 'string') {
        parts.push(el.attrs.content)
      }
    }
  }
  return parts.join('\n')
}

/** 会话标识：群聊用 guildId，私聊用 userId。 */
function sessionKey(session: any): string {
  if (!session) return 'unknown'
  if (session.isDirect) return `private:${session.userId}`
  return `group:${session.guildId || session.channelId || 'unknown'}`
}

/** 按与 before-chat 相同的规则筛选并匹配世界书条目。 */
function selectEntries(
  storage: LoreBookStorage,
  config: Config,
  scanText: string,
): WorldInfoEntry[] {
  const activePreset = storage.getActivePreset()
  const allowed = activePreset?.worldInfo?.length
    ? new Set(activePreset.worldInfo.map((item) => String(item).trim()).filter(Boolean))
    : undefined

  const allEntries = storage.getAllWorldInfo()
  const inScope = allEntries.filter((entry) => {
    if (!entry.enabled) return false
    if (!allowed) return true
    return allowed.has(entry.id) || allowed.has(entry.comment || '')
  })

  // 清洗在匹配之前完成，与 before-chat 保持一致
  const entries = inScope
    .map((entry) => ({ ...entry, content: prepareBody(entry.content, config) }))
    .filter((entry) => entry.content.length > 0)

  // 激活预设正文作为常驻条目，插在最前
  const presetBody = prepareBody(activePreset?.content, config)
  if (presetBody) {
    const timestamp = Date.now()
    entries.unshift({
      id: `preset-${activePreset.id}`,
      keys: [],
      content: presetBody,
      enabled: true,
      caseSensitive: false,
      constant: true,
      order: -1,
      insertPosition: 'before_char_defs',
      createdAt: timestamp,
      updatedAt: timestamp,
    })
  }

  const ordered = entries.sort((a, b) => a.order - b.order)
  const selected: WorldInfoEntry[] = []
  const maxDepth = Math.max(0, config.maxRecursionDepth)
  let text = scanText

  for (let round = 0; round <= maxDepth; round++) {
    let added = 0
    for (const entry of ordered) {
      if (selected.some((item) => item.id === entry.id)) continue
      const wholeWord = entry.matchWholeWord ?? config.matchWholeWord
      const hitKey = entry.keys.find((key) =>
        containsKeyword(text, key, entry.caseSensitive, wholeWord))
      const keywordMatched = Boolean(hitKey)
      const probabilityOk = entry.constant
        || !entry.useProbability
        || entry.probability === undefined
        || entry.probability >= 100
        || Math.random() * 100 < entry.probability
      if (!((entry.constant || keywordMatched) && probabilityOk)) continue
      selected.push(entry)
      text += `\n${entry.content}`
      added++
    }
    const recursive = selected.some((entry) => entry.recursiveScan ?? config.recursiveScan)
    if (!added || !recursive) break
  }
  return selected
}

/** 把条目正文按位置拼成一段纯文本，供直接塞进提示词。 */
function joinEntries(entries: WorldInfoEntry[]): string {
  return entries.map((entry) => entry.content).join('\n\n')
}

export function registerCharacterBridge(
  ctx: any,
  config: Config,
  storage: LoreBookStorage,
  logger: Logger,
  sink: LogSink = createSinkStub(logger, config),
): void {
  const chatluna = ctx.chatluna
  const renderer = chatluna?.promptRenderer
  if (!renderer || typeof renderer.registerFunctionProvider !== 'function') {
    sink.warn('character 桥接：未检测到 ChatLuna promptRenderer.registerFunctionProvider，{lorebook()} 函数不可用')
    return
  }

  const buildEntries = (ctxArg: FunctionArgs, label: string): WorldInfoEntry[] => {
    const session = ctxArg.configurable?.session
    const scanText = scanTextFromSession(session)
    sink.verbose(`[character/${label}] 会话=${sessionKey(session)} | 扫描文本 ${scanText.length} 字: ${preview(scanText, 160)}`)
    const selected = selectEntries(storage, config, scanText)
    sink.verbose(`[character/${label}] 命中 ${selected.length} 条: ${selected.map((e) => e.keys.join('/') || '常驻').join(', ') || '(无)'}`)
    return selected
  }

  const lorebookFn = (args: string[], variables: Record<string, any>, configurable: Record<string, any>): string => {
    if (!config.enabled || !config.injectLoreBooks) return ''
    try {
      const selected = buildEntries({ args, variables, configurable }, 'lorebook')
      const body = joinEntries(selected)
      sink.info(`[character] 渲染 {lorebook()} → ${selected.length} 条 / ${body.length} 字 | 会话=${sessionKey(configurable?.session)}`)
      return body
    } catch (error: any) {
      sink.warn('[character] lorebook() 执行失败:', error)
      return ''
    }
  }

  const presetFn = (_args: string[], _variables: Record<string, any>, _configurable: Record<string, any>): string => {
    if (!config.enabled) return ''
    try {
      return prepareBody(storage.getActivePreset()?.content, config)
    } catch {
      return ''
    }
  }

  const authorsNoteFn = (_args: string[], _variables: Record<string, any>, _configurable: Record<string, any>): string => {
    if (!config.enabled || !config.injectAuthorsNote) return ''
    try {
      return prepareBody(storage.getActivePreset()?.authorsNote, config)
    } catch {
      return ''
    }
  }

  // 多个别名，方便不同预设习惯；都指向同一实现
  const aliases = ['lorebook', 'lore_books', 'world_info', 'worldbook']
  for (const name of aliases) {
    renderer.registerFunctionProvider(name, lorebookFn)
  }
  renderer.registerFunctionProvider('lorebook_preset', presetFn)
  renderer.registerFunctionProvider('lorebook_authors_note', authorsNoteFn)

  sink.info(`character 桥接已就绪 | 可用函数: {${aliases.join('()}/{')}()}、{lorebook_preset()}、{lorebook_authors_note()}`)
}

// 避免循环依赖 diagnostics 的 createLogSink；这里给一个最小实现，正常调用都会传入 sink
function createSinkStub(logger: Logger, config: Config): LogSink {
  const level = (): string => config.logLevel || 'normal'
  return {
    info: (message: string) => { if (level() !== 'quiet') logger.info(`[lorebook] ${message}`) },
    verbose: (message: string) => { if (level() === 'verbose') logger.info(`[lorebook] ${message}`) },
    warn: (message: string, ...args: any[]) => logger.warn(`[lorebook] ${message}`, ...args),
  }
}
