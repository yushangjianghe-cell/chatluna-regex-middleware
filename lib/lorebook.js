"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareBody = prepareBody;
exports.messageText = messageText;
exports.isWordChar = isWordChar;
exports.containsKeyword = containsKeyword;
exports.registerLoreBookBridge = registerLoreBookBridge;
const sanitize_1 = require("./sanitize");
const diagnostics_1 = require("./diagnostics");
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
function registerLoreBookBridge(ctx, config, storage, logger, sink = (0, diagnostics_1.createLogSink)(logger, config), runtime = (0, diagnostics_1.createRuntime)()) {
    ctx.on('chatluna/before-chat', async (conversationId, _message, _variables, chatInterface) => {
        runtime.chatCount++;
        runtime.lastChatAt = Date.now();
        runtime.lastSkipReason = undefined;
        runtime.lastError = undefined;
        sink.info(`收到对话 | cid=${conversationId} | 第 ${runtime.chatCount} 轮 | 日志级别=${config.logLevel || 'normal'}`);
        sink.verbose(`当前消息文本: ${(0, diagnostics_1.preview)(messageText(_message), 120) || '(空)'}`);
        if (!config.enabled) {
            runtime.lastSkipReason = '插件已停用 (enabled=false)';
            sink.info(`跳过: ${runtime.lastSkipReason}`);
            return;
        }
        if (!config.injectLoreBooks) {
            runtime.lastSkipReason = '世界书注入已关闭 (injectLoreBooks=false)';
            sink.info(`跳过: ${runtime.lastSkipReason}`);
            return;
        }
        try {
            const activePreset = storage.getActivePreset();
            const allowed = activePreset?.worldInfo?.length
                ? new Set(activePreset.worldInfo.map((item) => String(item).trim()).filter(Boolean))
                : undefined;
            sink.verbose(`激活预设=${activePreset?.name || '无'} | 世界书范围=${allowed ? `仅绑定 ${allowed.size} 条` : '全部启用条目'}`);
            const allEntries = storage.getAllWorldInfo();
            const inScope = allEntries.filter((entry) => {
                if (!entry.enabled)
                    return false;
                if (!allowed)
                    return true;
                // 绑定项可能是条目 id，也可能是酒馆 comment/条目名；宽松匹配避免导入后 id 变化导致失联
                return allowed.has(entry.id) || allowed.has(entry.comment || '');
            });
            const rawLength = inScope.reduce((sum, entry) => sum + (entry.content?.length || 0), 0);
            const entries = inScope
                // 清洗在匹配之前完成，确保扫描与注入都用纯正文
                .map((entry) => ({ ...entry, content: prepareBody(entry.content, config) }))
                .filter((entry) => entry.content.length > 0);
            const cleanLength = entries.reduce((sum, entry) => sum + entry.content.length, 0);
            runtime.lastCandidateEntries = entries.length;
            sink.verbose(`条目筛选: 全部 ${allEntries.length} → 启用/范围内 ${inScope.length} → 清洗后 ${entries.length} | 正文 ${rawLength} → ${cleanLength} 字${config.sanitizeForOneBot ? ' (已清洗)' : ' (未清洗)'}`);
            if (rawLength !== cleanLength && config.sanitizeForOneBot) {
                sink.verbose(`OneBot 正文清洗共剥离 ${rawLength - cleanLength} 字的标记`);
            }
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
                sink.verbose(`预设正文 ${presetBody.length} 字 → 常驻条目(插入角色定义前): ${(0, diagnostics_1.preview)(presetBody, 100)}`);
            }
            const authorsNote = prepareBody(activePreset?.authorsNote, config);
            if (!entries.length && !authorsNote) {
                runtime.lastSkipReason = '没有可注入的世界书条目或预设正文';
                sink.info(`跳过: ${runtime.lastSkipReason}（请先在控制台导入/新建世界书）`);
                return;
            }
            if (authorsNote)
                sink.verbose(`作者注记 ${authorsNote.length} 字: ${(0, diagnostics_1.preview)(authorsNote, 100)}`);
            const history = typeof chatInterface?.chatHistory?.getMessages === 'function'
                ? await chatInterface.chatHistory.getMessages()
                : [];
            const depth = config.scanDepth > 0 ? config.scanDepth : history.length;
            const recent = history.slice(-depth).map(messageText);
            let scanText = [...recent, messageText(_message)].filter(Boolean).join('\n');
            runtime.lastScanMessages = recent.length + 1;
            sink.verbose(`历史消息 ${history.length} 条 | 扫描深度 ${depth} | 参与扫描 ${runtime.lastScanMessages} 条 | 扫描文本 ${scanText.length} 字: ${(0, diagnostics_1.preview)(scanText, 160)}`);
            const ordered = entries.sort((a, b) => a.order - b.order);
            const selected = [];
            const maxDepth = Math.max(0, config.maxRecursionDepth);
            for (let round = 0; round <= maxDepth; round++) {
                let added = 0;
                for (const entry of ordered) {
                    if (selected.some((item) => item.id === entry.id))
                        continue;
                    const wholeWord = entry.matchWholeWord ?? config.matchWholeWord;
                    const hitKey = entry.keys.find((key) => containsKeyword(scanText, key, entry.caseSensitive, wholeWord));
                    const keywordMatched = Boolean(hitKey);
                    // constant 条目始终常驻，不走概率；选择性条目按酒馆 probability 触发
                    const probabilityOk = entry.constant
                        || !entry.useProbability
                        || entry.probability === undefined
                        || entry.probability >= 100
                        || Math.random() * 100 < entry.probability;
                    const matched = (entry.constant || keywordMatched) && probabilityOk;
                    sink.verbose(`  [${entry.id}] 关键词=${entry.keys.join('/') || '(无)'} 常驻=${entry.constant} 命中=${keywordMatched ? `"${hitKey}"` : '否'}${entry.useProbability ? ` 概率=${entry.probability}%(${probabilityOk ? '通过' : '未通过'})` : ''} → ${matched ? '选中' : '跳过'}`);
                    if (!matched)
                        continue;
                    selected.push(entry);
                    scanText += `\n${entry.content}`;
                    added++;
                }
                const recursive = selected.some((entry) => entry.recursiveScan ?? config.recursiveScan);
                sink.verbose(`第 ${round} 轮: 新增 ${added} 条, 累计选中 ${selected.length} 条, 继续递归=${recursive}`);
                if (!added || !recursive)
                    break;
            }
            runtime.lastMatchedBooks = selected.length;
            const chatluna = ctx.chatluna;
            const manager = chatluna?.contextManager;
            if (!manager?.inject) {
                runtime.lastSkipReason = '未找到 ChatLuna contextManager.inject';
                sink.warn(`${runtime.lastSkipReason}，世界书注入已跳过；请确认 chatluna 插件已正确加载`);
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
                runtime.injectionCount++;
                runtime.lastInjectionAt = Date.now();
                runtime.lastInjectedBooks = books.length;
                sink.verbose(`lore_books 注入明细(${books.length}): ${books.map((book, index) => `#${index + 1}[${book.keywords.join('/') || '常驻'}|${book.insertPosition || 'default'}] ${(0, diagnostics_1.preview)(book.content, 100)}`).join(' ; ')}`);
            }
            else {
                sink.verbose('本轮无条目命中，未注入 lore_books');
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
                runtime.lastInjectedAuthorsNote = true;
                sink.verbose('authors_note 已注入');
            }
            else {
                runtime.lastInjectedAuthorsNote = false;
            }
            if (!selected.length && !runtime.lastInjectedAuthorsNote) {
                runtime.lastSkipReason = '扫描文本未命中任何关键词，且无常驻条目/作者注记';
                sink.info(`本轮无注入: ${runtime.lastSkipReason}`);
            }
            else {
                sink.info(`注入完成 | 世界书 ${selected.length} 条 | 作者注记 ${runtime.lastInjectedAuthorsNote ? 1 : 0} 条 | cid=${conversationId}`);
            }
            if (config.debug) {
                sink.info(`[debug] 命中条目: ${selected.map((item) => item.keys.join('/') || '常驻').join(', ')}`);
            }
        }
        catch (error) {
            runtime.lastError = error?.message || String(error);
            runtime.lastSkipReason = `注入异常: ${runtime.lastError}`;
            sink.warn('世界书注入失败:', error);
        }
    });
}
//# sourceMappingURL=lorebook.js.map