"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCharacterBridge = registerCharacterBridge;
const lorebook_1 = require("./lorebook");
const diagnostics_1 = require("./diagnostics");
/** 从 session 里尽力提取用于关键词扫描的文本。 */
function scanTextFromSession(session) {
    if (!session)
        return '';
    const parts = [];
    if (typeof session.content === 'string')
        parts.push(session.content);
    const elements = session.elements;
    if (Array.isArray(elements)) {
        for (const el of elements) {
            if (el?.type === 'text' && typeof el.attrs?.content === 'string') {
                parts.push(el.attrs.content);
            }
        }
    }
    return parts.join('\n');
}
/** 会话标识：群聊用 guildId，私聊用 userId。 */
function sessionKey(session) {
    if (!session)
        return 'unknown';
    if (session.isDirect)
        return `private:${session.userId}`;
    return `group:${session.guildId || session.channelId || 'unknown'}`;
}
/** 按与 before-chat 相同的规则筛选并匹配世界书条目。 */
function selectEntries(storage, config, scanText) {
    const activePreset = storage.getActivePreset();
    const allowed = activePreset?.worldInfo?.length
        ? new Set(activePreset.worldInfo.map((item) => String(item).trim()).filter(Boolean))
        : undefined;
    const allEntries = storage.getAllWorldInfo();
    const inScope = allEntries.filter((entry) => {
        if (!entry.enabled)
            return false;
        if (!allowed)
            return true;
        return allowed.has(entry.id) || allowed.has(entry.comment || '');
    });
    // 清洗在匹配之前完成，与 before-chat 保持一致
    const entries = inScope
        .map((entry) => ({ ...entry, content: (0, lorebook_1.prepareBody)(entry.content, config) }))
        .filter((entry) => entry.content.length > 0);
    // 激活预设正文作为常驻条目，插在最前
    const presetBody = (0, lorebook_1.prepareBody)(activePreset?.content, config);
    if (presetBody) {
        const timestamp = Date.now();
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
        });
    }
    const ordered = entries.sort((a, b) => a.order - b.order);
    const selected = [];
    const maxDepth = Math.max(0, config.maxRecursionDepth);
    let text = scanText;
    for (let round = 0; round <= maxDepth; round++) {
        let added = 0;
        for (const entry of ordered) {
            if (selected.some((item) => item.id === entry.id))
                continue;
            const wholeWord = entry.matchWholeWord ?? config.matchWholeWord;
            const hitKey = entry.keys.find((key) => (0, lorebook_1.containsKeyword)(text, key, entry.caseSensitive, wholeWord));
            const keywordMatched = Boolean(hitKey);
            const probabilityOk = entry.constant
                || !entry.useProbability
                || entry.probability === undefined
                || entry.probability >= 100
                || Math.random() * 100 < entry.probability;
            if (!((entry.constant || keywordMatched) && probabilityOk))
                continue;
            selected.push(entry);
            text += `\n${entry.content}`;
            added++;
        }
        const recursive = selected.some((entry) => entry.recursiveScan ?? config.recursiveScan);
        if (!added || !recursive)
            break;
    }
    return selected;
}
/** 把条目正文按位置拼成一段纯文本，供直接塞进提示词。 */
function joinEntries(entries) {
    return entries.map((entry) => entry.content).join('\n\n');
}
function registerCharacterBridge(ctx, config, storage, logger, sink = createSinkStub(logger, config)) {
    const chatluna = ctx.chatluna;
    const renderer = chatluna?.promptRenderer;
    if (!renderer || typeof renderer.registerFunctionProvider !== 'function') {
        sink.warn('character 桥接：未检测到 ChatLuna promptRenderer.registerFunctionProvider，{lorebook()} 函数不可用');
        return;
    }
    const buildEntries = (ctxArg, label) => {
        const session = ctxArg.configurable?.session;
        const scanText = scanTextFromSession(session);
        sink.verbose(`[character/${label}] 会话=${sessionKey(session)} | 扫描文本 ${scanText.length} 字: ${(0, diagnostics_1.preview)(scanText, 160)}`);
        const selected = selectEntries(storage, config, scanText);
        sink.verbose(`[character/${label}] 命中 ${selected.length} 条: ${selected.map((e) => e.keys.join('/') || '常驻').join(', ') || '(无)'}`);
        return selected;
    };
    const lorebookFn = (args, variables, configurable) => {
        if (!config.enabled || !config.injectLoreBooks)
            return '';
        try {
            const selected = buildEntries({ args, variables, configurable }, 'lorebook');
            const body = joinEntries(selected);
            sink.info(`[character] 渲染 {lorebook()} → ${selected.length} 条 / ${body.length} 字 | 会话=${sessionKey(configurable?.session)}`);
            return body;
        }
        catch (error) {
            sink.warn('[character] lorebook() 执行失败:', error);
            return '';
        }
    };
    const presetFn = (_args, _variables, _configurable) => {
        if (!config.enabled)
            return '';
        try {
            return (0, lorebook_1.prepareBody)(storage.getActivePreset()?.content, config);
        }
        catch {
            return '';
        }
    };
    const authorsNoteFn = (_args, _variables, _configurable) => {
        if (!config.enabled || !config.injectAuthorsNote)
            return '';
        try {
            return (0, lorebook_1.prepareBody)(storage.getActivePreset()?.authorsNote, config);
        }
        catch {
            return '';
        }
    };
    // 多个别名，方便不同预设习惯；都指向同一实现
    const aliases = ['lorebook', 'lore_books', 'world_info', 'worldbook'];
    for (const name of aliases) {
        renderer.registerFunctionProvider(name, lorebookFn);
    }
    renderer.registerFunctionProvider('lorebook_preset', presetFn);
    renderer.registerFunctionProvider('lorebook_authors_note', authorsNoteFn);
    sink.info(`character 桥接已就绪 | 可用函数: {${aliases.join('()}/{')}()}、{lorebook_preset()}、{lorebook_authors_note()}`);
}
// 避免循环依赖 diagnostics 的 createLogSink；这里给一个最小实现，正常调用都会传入 sink
function createSinkStub(logger, config) {
    const level = () => config.logLevel || 'normal';
    return {
        info: (message) => { if (level() !== 'quiet')
            logger.info(`[lorebook] ${message}`); },
        verbose: (message) => { if (level() === 'verbose')
            logger.info(`[lorebook] ${message}`); },
        warn: (message, ...args) => logger.warn(`[lorebook] ${message}`, ...args),
    };
}
//# sourceMappingURL=character.js.map