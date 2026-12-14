"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerLoreBookBridge = registerLoreBookBridge;
const sanitize_1 = require("./sanitize");
/** 按配置决定是否清洗正文，只保留 OneBot 可正确渲染的纯文字。 */
function prepareBody(text, config) {
    const value = text || '';
    return config.sanitizeForOneBot ? (0, sanitize_1.toPlainBody)(value) : value;
}
function messageText(message) {
    const content = message?.content;
    if (typeof content === 'string')
        return content;
    if (Array.isArray(content)) {
        return content.map((part) => {
            if (typeof part === 'string')
                return part;
            return typeof part?.text === 'string' ? part.text : '';
        }).join(' ');
    }
    return '';
}
function isWordChar(char) {
    if (!char)
        return false;
    return (char >= 'a' && char <= 'z')
        || (char >= 'A' && char <= 'Z')
        || (char >= '0' && char <= '9')
        || char === '_'
        || char.charCodeAt(0) > 127;
}
function containsKeyword(text, keyword, caseSensitive, wholeWord) {
    if (!keyword)
        return false;
    const haystack = caseSensitive ? text : text.toLowerCase();
    const needle = caseSensitive ? keyword : keyword.toLowerCase();
    let from = 0;
    while (from <= haystack.length) {
        const index = haystack.indexOf(needle, from);
        if (index === -1)
            return false;
        if (!wholeWord)
            return true;
        const before = index > 0 ? haystack[index - 1] : '';
        const after = index + needle.length < haystack.length ? haystack[index + needle.length] : '';
        if (!isWordChar(before) && !isWordChar(after))
            return true;
        from = index + needle.length;
    }
    return false;
}
function registerLoreBookBridge(ctx, config, storage, logger) {
    ctx.on('chatluna/before-chat', async (conversationId, _message, _variables, chatInterface) => {
        if (!config.enabled || !config.injectLoreBooks)
            return;
        try {
            const activePreset = storage.getActivePreset();
            const allowedIds = activePreset?.worldInfo?.length
                ? new Set(activePreset.worldInfo)
                : undefined;
            const entries = storage.getAllWorldInfo()
                .filter((entry) => entry.enabled && (!allowedIds || allowedIds.has(entry.id)))
                // 清洗在匹配之前完成，确保扫描与注入都用纯正文
                .map((entry) => ({ ...entry, content: prepareBody(entry.content, config) }))
                .filter((entry) => entry.content.length > 0);
            const presetBody = prepareBody(activePreset?.content, config);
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
            const authorsNote = prepareBody(activePreset?.authorsNote, config);
            if (!entries.length && !authorsNote)
                return;
            const history = typeof chatInterface?.chatHistory?.getMessages === 'function'
                ? await chatInterface.chatHistory.getMessages()
                : [];
            const depth = config.scanDepth > 0 ? config.scanDepth : history.length;
            const recent = history.slice(-depth).map(messageText);
            let scanText = [...recent, messageText(_message)].filter(Boolean).join('\n');
            const ordered = entries.sort((a, b) => a.order - b.order);
            const selected = [];
            const maxDepth = Math.max(0, config.maxRecursionDepth);
            for (let round = 0; round <= maxDepth; round++) {
                let added = false;
                for (const entry of ordered) {
                    if (selected.some((item) => item.id === entry.id))
                        continue;
                    const wholeWord = entry.matchWholeWord ?? config.matchWholeWord;
                    const keywordMatched = entry.keys.some((key) => containsKeyword(scanText, key, entry.caseSensitive, wholeWord));
                    // constant 条目始终常驻，不走概率；选择性条目按酒馆 probability 触发
                    const probabilityOk = entry.constant
                        || !entry.useProbability
                        || entry.probability === undefined
                        || entry.probability >= 100
                        || Math.random() * 100 < entry.probability;
                    if (!(entry.constant || keywordMatched) || !probabilityOk)
                        continue;
                    selected.push(entry);
                    scanText += `\n${entry.content}`;
                    added = true;
                }
                const recursive = selected.some((entry) => entry.recursiveScan ?? config.recursiveScan);
                if (!added || !recursive)
                    break;
            }
            const chatluna = ctx.chatluna;
            const manager = chatluna?.contextManager;
            if (!manager?.inject) {
                logger.warn('未找到 ChatLuna contextManager，世界书注入已跳过');
                return;
            }
            if (selected.length) {
                const books = selected.map((entry) => ({
                    keywords: entry.keys,
                    content: entry.content,
                    constant: entry.constant,
                    caseSensitive: entry.caseSensitive,
                    insertPosition: entry.insertPosition === 'default' ? undefined : entry.insertPosition,
                    scanDepth: entry.scanDepth ?? config.scanDepth,
                    recursiveScan: entry.recursiveScan ?? config.recursiveScan,
                    maxRecursionDepth: entry.maxRecursionDepth ?? config.maxRecursionDepth,
                    matchWholeWord: entry.matchWholeWord ?? config.matchWholeWord,
                }));
                manager.inject({
                    conversationId,
                    name: 'lore_books',
                    value: books,
                    once: true,
                });
                if (config.debug) {
                    logger.debug(`[世界书] 注入 ${books.length} 条: ${selected.map((item) => item.keys.join('/') || '常驻').join(', ')}`);
                }
            }
            if (config.injectAuthorsNote && authorsNote) {
                manager.inject({
                    conversationId,
                    name: 'authors_note',
                    value: {
                        content: authorsNote,
                        insertPosition: 'in_chat',
                        insertDepth: 0,
                        insertFrequency: 1,
                    },
                    once: true,
                });
            }
        }
        catch (error) {
            logger.warn('世界书注入失败:', error);
        }
    });
}
//# sourceMappingURL=lorebook.js.map