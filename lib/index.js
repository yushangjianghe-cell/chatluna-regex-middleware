"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Config = exports.schema = exports.inject = exports.name = void 0;
exports.apply = apply;
const koishi_1 = require("koishi");
const path_1 = __importDefault(require("path"));
const crypto_1 = require("crypto");
const storage_1 = require("./storage");
const lorebook_1 = require("./lorebook");
const character_1 = require("./character");
const diagnostics_1 = require("./diagnostics");
exports.name = 'chatluna-lorebook';
exports.inject = {
    required: ['chatluna'],
    optional: ['console', 'server'],
};
exports.schema = koishi_1.Schema.object({
    enabled: koishi_1.Schema.boolean().default(true).description('启用插件'),
    dataFile: koishi_1.Schema.string().default('./data/chatluna-lorebook/data.json').description('世界书与预设数据文件'),
    injectLoreBooks: koishi_1.Schema.boolean().default(true).description('将命中的世界书注入 ChatLuna 上下文'),
    injectAuthorsNote: koishi_1.Schema.boolean().default(true).description('注入激活预设中的作者注记'),
    characterBridge: koishi_1.Schema.boolean().default(true).description('向 chatluna-character 伪装插件注册 {lorebook()} 等模板函数，让角色预设也能读世界书（需在 character 预设里写占位符）'),
    scanDepth: koishi_1.Schema.number().default(12).min(0).description('关键词扫描的消息深度，0 表示全部'),
    recursiveScan: koishi_1.Schema.boolean().default(false).description('允许嵌套关键词触发其他世界书'),
    maxRecursionDepth: koishi_1.Schema.number().default(2).min(0).max(8).description('嵌套扫描最大层数'),
    matchWholeWord: koishi_1.Schema.boolean().default(false).description('关键词按完整词匹配'),
    sanitizeForOneBot: koishi_1.Schema.boolean().default(true).description('注入前清洗预设与世界书正文：剥离 Markdown、HTML、CQ 码、花括号宏等 OneBot/QQ 不支持的标记，只保留纯文字正文'),
    logLevel: koishi_1.Schema.union(['quiet', 'normal', 'verbose']).default('normal')
        .description('输出日志详细程度：quiet 静默 / normal 每轮对话结果 / verbose 全链路细节（关键词判定、清洗前后、注入内容）'),
    debug: koishi_1.Schema.boolean().default(false).description('启用调试日志'),
}).description('ChatLuna 世界书与预设管理');
exports.Config = exports.schema;
function parseKeys(value) {
    if (Array.isArray(value))
        return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value === 'string')
        return value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
    return [];
}
function apply(ctx, config) {
    const logger = ctx.logger('chatluna-lorebook');
    const sink = (0, diagnostics_1.createLogSink)(logger, config);
    const runtime = (0, diagnostics_1.createRuntime)();
    const storage = new storage_1.LoreBookStorage(ctx.baseDir, logger, config.dataFile);
    // 这一条是"插件到底有没有被加载"的判据：日志里没有它，说明加载的就是旧版本或 alias 残包
    sink.info(`插件已加载 v${diagnostics_1.PLUGIN_VERSION} | 日志级别=${config.logLevel || 'normal'} | 启用=${config.enabled} | 注入世界书=${config.injectLoreBooks} | character桥接=${config.characterBridge !== false ? '开' : '关'} | 数据文件=${config.dataFile || '(默认)'}`);
    ctx.on('ready', async () => {
        await storage.initialize();
        const worldInfo = storage.getAllWorldInfo();
        const presets = storage.getAllPresets();
        const active = storage.getActivePreset();
        const cmReady = Boolean(ctx.chatluna?.contextManager);
        sink.info(`就绪 | 数据文件=${storage.dataFile} | 世界书 ${worldInfo.length} 条(启用 ${worldInfo.filter((item) => item.enabled).length}) | 预设 ${presets.length} 个 | 激活预设=${active?.name || '无'} | contextManager=${cmReady ? '可用' : '不可用'}`);
        if (!cmReady)
            sink.warn('未检测到 ChatLuna contextManager，世界书注入将不可用；请确认 chatluna 插件已加载');
        if (!worldInfo.length && !presets.length)
            sink.warn('当前没有任何世界书条目或预设，对话时不会注入任何内容');
    });
    if (config.enabled) {
        (0, lorebook_1.registerLoreBookBridge)(ctx, config, storage, logger, sink, runtime);
        sink.info('已挂载 chatluna/before-chat 监听，等待对话触发');
    }
    else {
        sink.warn('插件处于停用状态，未挂载 chatluna/before-chat 监听');
    }
    if (config.enabled && config.characterBridge !== false) {
        (0, character_1.registerCharacterBridge)(ctx, config, storage, logger, sink);
    }
    else if (config.characterBridge === false) {
        sink.warn('character 桥接已关闭（characterBridge=false），{lorebook()} 函数不可用');
    }
    const baseDir = typeof __dirname === 'undefined' ? process.cwd() : __dirname;
    ctx.inject(['console'], (consoleCtx) => {
        consoleCtx.console.addEntry({
            dev: path_1.default.resolve(baseDir, '../client/index.ts').replace(/\\/g, '/'),
            prod: path_1.default.resolve(baseDir, '../dist').replace(/\\/g, '/'),
        });
        consoleCtx.console.addListener('lorebook/get-config', async () => ({ ...config }));
        consoleCtx.console.addListener('lorebook/set-config', async (data) => {
            const keys = ['enabled', 'injectLoreBooks', 'injectAuthorsNote', 'characterBridge', 'scanDepth',
                'recursiveScan', 'maxRecursionDepth', 'matchWholeWord', 'sanitizeForOneBot', 'logLevel', 'debug'];
            keys.forEach((key) => {
                if (data[key] !== undefined)
                    config[key] = data[key];
            });
            sink.info(`配置已更新 | 日志级别=${config.logLevel} | 启用=${config.enabled} | 注入世界书=${config.injectLoreBooks} | 清洗=${config.sanitizeForOneBot} | debug=${config.debug}`);
            return { success: true };
        });
        consoleCtx.console.addListener('lorebook/get-world-info', async () => storage.getAllWorldInfo());
        consoleCtx.console.addListener('lorebook/create-world-info', async (data) => {
            const keys = parseKeys(data.keys);
            if (!keys.length || !data.content?.trim())
                throw new Error('关键词和内容不能为空');
            return storage.addWorldInfo({
                id: (0, crypto_1.randomUUID)(),
                keys,
                content: String(data.content),
                enabled: data.enabled !== false,
                caseSensitive: Boolean(data.caseSensitive),
                constant: Boolean(data.constant),
                order: Number(data.order) || 0,
                insertPosition: data.insertPosition || 'default',
                scanDepth: data.scanDepth,
                recursiveScan: data.recursiveScan,
                maxRecursionDepth: data.maxRecursionDepth,
            });
        });
        consoleCtx.console.addListener('lorebook/update-world-info', async (data) => {
            const { id, ...updates } = data;
            if (updates.keys !== undefined)
                updates.keys = parseKeys(updates.keys);
            const updated = await storage.updateWorldInfo(id, updates);
            if (!updated)
                throw new Error('世界书条目不存在');
            return updated;
        });
        consoleCtx.console.addListener('lorebook/delete-world-info', async (data) => {
            await storage.deleteWorldInfo(data.id);
            return { success: true };
        });
        consoleCtx.console.addListener('lorebook/reorder-world-info', async (data) => {
            await storage.reorderWorldInfo(data);
            return { success: true };
        });
        consoleCtx.console.addListener('lorebook/get-presets', async () => storage.getAllPresets());
        consoleCtx.console.addListener('lorebook/create-preset', async (data) => {
            if (!data.name?.trim())
                throw new Error('预设名称不能为空');
            return storage.addPreset({
                id: (0, crypto_1.randomUUID)(),
                name: String(data.name).trim(),
                description: data.description || '',
                content: data.content || '',
                authorsNote: data.authorsNote || '',
                worldInfo: Array.isArray(data.worldInfo) ? data.worldInfo : [],
                enabled: data.enabled !== false,
            });
        });
        consoleCtx.console.addListener('lorebook/update-preset', async (data) => {
            const { id, ...updates } = data;
            const updated = await storage.updatePreset(id, updates);
            if (!updated)
                throw new Error('预设不存在');
            return updated;
        });
        consoleCtx.console.addListener('lorebook/delete-preset', async (data) => {
            await storage.deletePreset(data.id);
            return { success: true };
        });
        consoleCtx.console.addListener('lorebook/apply-preset', async (data) => {
            const preset = await storage.applyPreset(data.id);
            if (!preset)
                throw new Error('预设不存在');
            return { success: true, name: preset.name };
        });
        consoleCtx.console.addListener('lorebook/clear-preset', async () => {
            await storage.clearActivePreset();
            return { success: true };
        });
        consoleCtx.console.addListener('lorebook/clear-presets', async () => {
            const count = await storage.clearPresets();
            sink.info(`已清空全部预设 ${count} 条，并取消当前激活预设`);
            return { success: true, count };
        });
        consoleCtx.console.addListener('lorebook/dedupe-presets', async () => {
            const result = await storage.dedupePresets();
            sink.info(`预设去重完成 | 删除 ${result.removed} 条重复，保留 ${result.kept} 条`);
            return { success: true, ...result };
        });
        consoleCtx.console.addListener('lorebook/get-status', async () => {
            const worldInfo = storage.getAllWorldInfo();
            const presets = storage.getAllPresets();
            const active = storage.getActivePreset();
            return {
                pluginEnabled: config.enabled,
                chatlunaReady: Boolean(ctx.chatluna?.contextManager),
                stats: {
                    totalWorldInfo: worldInfo.length,
                    enabledWorldInfo: worldInfo.filter((item) => item.enabled).length,
                    totalPresets: presets.length,
                },
                activePreset: active ? { id: active.id, name: active.name } : null,
                dataFile: storage.dataFile,
                version: diagnostics_1.PLUGIN_VERSION,
                logLevel: config.logLevel,
                runtime: {
                    ...runtime,
                    lastChatAgo: (0, diagnostics_1.ago)(runtime.lastChatAt),
                    lastInjectionAgo: (0, diagnostics_1.ago)(runtime.lastInjectionAt),
                },
            };
        });
        consoleCtx.console.addListener('lorebook/import', async (data) => {
            if (!data?.content)
                throw new Error('未读取到文件内容');
            try {
                const payload = JSON.parse(data.content);
                const result = await storage.importData(payload, data.filename);
                let message = `导入完成：世界书 ${result.worldInfo} 条，预设 ${result.presets} 个`;
                if (result.tavern) {
                    message += `；识别为酒馆/Tavo 预设文件，已把 ${result.tavern.blockCount} 个启用提示词块合并为「${result.tavern.presetName}」(${result.tavern.totalLength} 字) 并自动应用`;
                }
                sink.info(message);
                return { success: true, message };
            }
            catch (error) {
                logger.error('导入失败:', error);
                throw new Error(error?.message || '文件格式错误');
            }
        });
    });
    ctx.inject(['server'], (serverCtx) => {
        const sendJson = (koaCtx, filename, payload) => {
            koaCtx.set('Content-Disposition', `attachment; filename="${filename}"`);
            koaCtx.set('Content-Type', 'application/json; charset=utf-8');
            koaCtx.body = JSON.stringify(payload, null, 2);
        };
        serverCtx.server.get('/lorebook/download-world-info', async (koaCtx) => {
            sendJson(koaCtx, 'world-info.json', { worldInfo: storage.getAllWorldInfo() });
        });
        serverCtx.server.get('/lorebook/download-presets', async (koaCtx) => {
            sendJson(koaCtx, 'presets.json', { presets: storage.getAllPresets() });
        });
        serverCtx.server.get('/lorebook/download-all', async (koaCtx) => {
            sendJson(koaCtx, 'chatluna-lorebook.json', storage.exportData());
        });
        // 浏览器直接访问即可拿到运行时诊断快照，用于确认插件是否真的生效
        serverCtx.server.get('/lorebook/diagnose', async (koaCtx) => {
            const worldInfo = storage.getAllWorldInfo();
            const presets = storage.getAllPresets();
            const active = storage.getActivePreset();
            const cmReady = Boolean(ctx.chatluna?.contextManager);
            const hints = [];
            if (!config.enabled)
                hints.push('插件已停用（enabled=false）');
            if (!config.injectLoreBooks)
                hints.push('世界书注入已关闭（injectLoreBooks=false）');
            if (config.characterBridge === false)
                hints.push('character 桥接已关闭（characterBridge=false）');
            if (!cmReady)
                hints.push('ChatLuna contextManager 不可用，注入会跳过；character 的 {lorebook()} 函数不依赖 contextManager，仍可用');
            if (!worldInfo.length && !presets.length)
                hints.push('没有世界书条目或预设，没有内容可注入');
            if (!runtime.chatCount)
                hints.push('chatluna/before-chat 从未触发：可能是插件加载的是旧版本，或 ChatLuna 版本不匹配');
            if (runtime.lastSkipReason)
                hints.push(`最近一次跳过原因：${runtime.lastSkipReason}`);
            if (runtime.lastError)
                hints.push(`最近一次异常：${runtime.lastError}`);
            if (!hints.length)
                hints.push('链路正常，最后一次对话已成功注入');
            sendJson(koaCtx, 'lorebook-diagnose.json', {
                pluginLoaded: true,
                version: diagnostics_1.PLUGIN_VERSION,
                logLevel: config.logLevel,
                config: { ...config },
                chatluna: {
                    contextManager: cmReady,
                    promptRenderer: Boolean(ctx.chatluna?.promptRenderer?.registerFunctionProvider),
                    characterBridge: config.enabled && config.characterBridge !== false,
                },
                storage: {
                    dataFile: storage.dataFile,
                    totalWorldInfo: worldInfo.length,
                    enabledWorldInfo: worldInfo.filter((item) => item.enabled).length,
                    totalPresets: presets.length,
                    activePreset: active ? { id: active.id, name: active.name, worldInfo: active.worldInfo } : null,
                },
                runtime: {
                    ...runtime,
                    startedAtAgo: (0, diagnostics_1.ago)(runtime.startedAt),
                    lastChatAgo: (0, diagnostics_1.ago)(runtime.lastChatAt),
                    lastInjectionAgo: (0, diagnostics_1.ago)(runtime.lastInjectionAt),
                },
                hints,
            });
        });
        sink.info('诊断端点已就绪: /lorebook/diagnose');
    });
}
//# sourceMappingURL=index.js.map