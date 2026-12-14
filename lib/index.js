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
    scanDepth: koishi_1.Schema.number().default(12).min(0).description('关键词扫描的消息深度，0 表示全部'),
    recursiveScan: koishi_1.Schema.boolean().default(false).description('允许嵌套关键词触发其他世界书'),
    maxRecursionDepth: koishi_1.Schema.number().default(2).min(0).max(8).description('嵌套扫描最大层数'),
    matchWholeWord: koishi_1.Schema.boolean().default(false).description('关键词按完整词匹配'),
    sanitizeForOneBot: koishi_1.Schema.boolean().default(true).description('注入前清洗预设与世界书正文：剥离 Markdown、HTML、CQ 码、花括号宏等 OneBot/QQ 不支持的标记，只保留纯文字正文'),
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
    const storage = new storage_1.LoreBookStorage(ctx.baseDir, logger, config.dataFile);
    ctx.on('ready', async () => {
        await storage.initialize();
        logger.info('ChatLuna 世界书与预设已就绪');
    });
    if (config.enabled)
        (0, lorebook_1.registerLoreBookBridge)(ctx, config, storage, logger);
    const baseDir = typeof __dirname === 'undefined' ? process.cwd() : __dirname;
    ctx.inject(['console'], (consoleCtx) => {
        consoleCtx.console.addEntry({
            dev: path_1.default.resolve(baseDir, '../client/index.ts').replace(/\\/g, '/'),
            prod: path_1.default.resolve(baseDir, '../dist').replace(/\\/g, '/'),
        });
        consoleCtx.console.addListener('lorebook/get-config', async () => ({ ...config }));
        consoleCtx.console.addListener('lorebook/set-config', async (data) => {
            const keys = ['enabled', 'injectLoreBooks', 'injectAuthorsNote', 'scanDepth',
                'recursiveScan', 'maxRecursionDepth', 'matchWholeWord', 'sanitizeForOneBot', 'debug'];
            keys.forEach((key) => {
                if (data[key] !== undefined)
                    config[key] = data[key];
            });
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
            };
        });
        consoleCtx.console.addListener('lorebook/import', async (data) => {
            if (!data?.content)
                throw new Error('未读取到文件内容');
            try {
                const payload = JSON.parse(data.content);
                const result = await storage.importData(payload);
                return {
                    success: true,
                    message: `导入完成：世界书 ${result.worldInfo} 条，预设 ${result.presets} 个`,
                };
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
    });
}
//# sourceMappingURL=index.js.map