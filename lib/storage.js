"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoreBookStorage = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const INSERT_POSITIONS = [
    'default',
    'before_char_defs',
    'after_char_defs',
    'before_example_messages',
    'after_example_messages',
];
function now() {
    return Date.now();
}
function toKeyList(value) {
    if (Array.isArray(value)) {
        return value.map((item) => String(item ?? '').trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
        return value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
    }
    return [];
}
function normalizeInsertPosition(value) {
    if (INSERT_POSITIONS.includes(value))
        return value;
    // SillyTavern world info 的 position 是数字：
    // 0 = before char defs, 1 = after char defs, 2 = before examples, 4 = after examples
    const map = {
        0: 'before_char_defs',
        1: 'after_char_defs',
        2: 'before_example_messages',
        4: 'after_example_messages',
    };
    if (typeof value === 'number' && map[value])
        return map[value];
    if (typeof value === 'string' && /^\d+$/.test(value) && map[Number(value)])
        return map[Number(value)];
    return 'default';
}
/** 把任意对象/数组形态的条目集合摊平成数组，兼容酒馆的 { "0": {...}, "1": {...} }。 */
function toEntryArray(value) {
    if (Array.isArray(value))
        return value;
    if (value && typeof value === 'object') {
        return Object.keys(value)
            .sort((a, b) => {
            const na = Number(a);
            const nb = Number(b);
            return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : a.localeCompare(b);
        })
            .map((key) => value[key])
            .filter((item) => item && typeof item === 'object');
    }
    return [];
}
/**
 * SillyTavern / Tavo 的「预设文件」不是本插件的「预设方案」格式。
 *
 * 它的顶层 prompts 是几百个提示词块，由 prompt_order 决定哪些启用、
 * 按什么顺序注入。早期把每个块当成一条预设方案导入，会产生几百条
 * 只有名字的空壳，且一次只能应用一个，等于整套预设无法生效。
 * 这里把启用块按酒馆顺序合并成一个预设，导入后自动应用。
 */
function parseTavernPreset(data, filename) {
    const prompts = Array.isArray(data?.prompts) ? data.prompts : [];
    if (!prompts.length)
        return null;
    const isTavern = prompts.some((item) => item && typeof item === 'object'
        && typeof item.identifier === 'string'
        && ('injection_position' in item || 'injection_order' in item || 'system_prompt' in item || 'role' in item));
    if (!isTavern)
        return null;
    const byId = new Map();
    prompts.forEach((item) => {
        if (item && typeof item.identifier === 'string')
            byId.set(item.identifier, item);
    });
    const orderList = Array.isArray(data?.prompt_order)
        && Array.isArray(data.prompt_order[0]?.order)
        ? data.prompt_order[0].order
        : [];
    const selected = [];
    if (orderList.length) {
        orderList.forEach((item) => {
            if (!item)
                return;
            const block = byId.get(String(item.identifier));
            if (!block)
                return;
            // prompt_order 是酒馆真正的开关表，优先于 prompts[].enabled
            const enabled = item.enabled === undefined ? block.enabled : item.enabled;
            if (enabled)
                selected.push(block);
        });
    }
    else {
        selected.push(...prompts.filter((item) => item?.enabled));
    }
    const contents = selected
        .map((item) => (typeof item.content === 'string' ? item.content.trim() : ''))
        .filter(Boolean);
    if (!contents.length)
        return null;
    // 酒馆预设文件常捆绑正则脚本。本插件不执行正则（QQ/OneBot 不兼容），只保留名称供查看。
    const boundRegex = [];
    const extensions = data?.extensions || {};
    const regexSources = Array.isArray(extensions.regex_scripts)
        ? extensions.regex_scripts
        : (Array.isArray(extensions.SPreset?.RegexBinding?.regexes)
            ? extensions.SPreset.RegexBinding.regexes
            : []);
    regexSources.forEach((item) => {
        const label = item?.scriptName || item?.name;
        if (label && !boundRegex.includes(String(label)))
            boundRegex.push(String(label));
    });
    const regexGroup = extensions.tavo_regex_group;
    if (Array.isArray(regexGroup?.entries)) {
        regexGroup.entries.forEach((item) => {
            if (item?.name && !boundRegex.includes(String(item.name)))
                boundRegex.push(String(item.name));
        });
    }
    const timestamp = now();
    const baseName = (filename || '').replace(/\.(json|txt|jsonl)$/i, '').trim();
    const name = baseName || `酒馆预设 (${contents.length} 块)`;
    const content = contents.join('\n\n');
    const notes = [`合并 ${contents.length} 个启用提示词块，共 ${content.length} 字`];
    if (boundRegex.length)
        notes.push(`捆绑正则 ${boundRegex.length} 条（仅记录，不执行）`);
    return {
        preset: {
            id: `tavern-preset-${timestamp}`,
            name,
            description: `酒馆/Tavo 预设：${notes.join('；')}`,
            content,
            authorsNote: '',
            worldInfo: [],
            boundRegex,
            enabled: true,
            createdAt: timestamp,
            updatedAt: timestamp,
        },
        info: {
            presetName: name,
            blockCount: contents.length,
            totalLength: content.length,
            skippedEmpty: selected.length - contents.length,
        },
    };
}
class LoreBookStorage {
    constructor(root, logger, dataFile = './data/chatluna-lorebook/data.json') {
        this.root = root;
        this.logger = logger;
        this.worldInfo = new Map();
        this.presets = new Map();
        this.dataFile = path_1.default.isAbsolute(dataFile)
            ? path_1.default.normalize(dataFile)
            : path_1.default.resolve(root, dataFile.replace(/\\/g, '/').replace(/^\.\//, ''));
        const dir = path_1.default.dirname(this.dataFile);
        if (!fs_1.default.existsSync(dir))
            fs_1.default.mkdirSync(dir, { recursive: true });
        this.logger.info(`数据文件: ${this.dataFile}`);
    }
    normalizeWorldInfo(entry, index) {
        if (!entry || typeof entry !== 'object')
            return null;
        // 酒馆把触发词放在 key，次关键词放在 keysecondary；两者都作为触发词
        const keys = [...toKeyList(entry.keys ?? entry.keywords), ...toKeyList(entry.key), ...toKeyList(entry.keysecondary)]
            .filter((item, i, arr) => arr.indexOf(item) === i);
        const content = typeof entry.content === 'string'
            ? entry.content
            : typeof entry.text === 'string'
                ? entry.text
                : '';
        if (!content.trim())
            return null;
        const timestamp = now();
        // 自定义字符串 id 优先；酒馆的数字 uid 太容易冲突，改用 comment 生成可读 id
        const uidSuffix = entry.uid !== undefined && entry.uid !== null ? `-${entry.uid}` : '';
        const commentId = typeof entry.comment === 'string' && entry.comment.trim()
            ? `lore-${entry.comment.trim().replace(/[^\w\u4e00-\u9fa5-]/g, '_').slice(0, 36)}${uidSuffix}`
            : '';
        const rawId = typeof entry.id === 'string' ? entry.id.trim() : '';
        const id = rawId || commentId || (entry.uid !== undefined && entry.uid !== null
            ? `lore-uid-${entry.uid}`
            : `lore-${index}-${timestamp}`);
        const probability = Number(entry.probability);
        return {
            id,
            keys,
            content,
            enabled: entry.enabled === undefined ? entry.disable !== true : Boolean(entry.enabled),
            caseSensitive: Boolean(entry.caseSensitive),
            constant: Boolean(entry.constant),
            order: Number.isFinite(Number(entry.order)) ? Number(entry.order) : index,
            insertPosition: normalizeInsertPosition(entry.insertPosition ?? entry.position),
            scanDepth: Number.isFinite(Number(entry.scanDepth)) && Number(entry.scanDepth) > 0
                ? Number(entry.scanDepth)
                : undefined,
            recursiveScan: entry.recursiveScan === undefined ? undefined : Boolean(entry.recursiveScan),
            maxRecursionDepth: Number.isFinite(Number(entry.maxRecursionDepth))
                ? Number(entry.maxRecursionDepth)
                : undefined,
            comment: typeof entry.comment === 'string' ? entry.comment : undefined,
            probability: Number.isFinite(probability) ? Math.min(100, Math.max(0, probability)) : undefined,
            useProbability: entry.useProbability === undefined ? undefined : Boolean(entry.useProbability),
            matchWholeWord: entry.matchWholeWords === undefined
                ? entry.matchWholeWord === undefined ? undefined : Boolean(entry.matchWholeWord)
                : Boolean(entry.matchWholeWords),
            createdAt: Number(entry.createdAt) || timestamp,
            updatedAt: Number(entry.updatedAt) || timestamp,
        };
    }
    normalizePreset(preset, index) {
        if (!preset || typeof preset !== 'object')
            return null;
        const name = typeof preset.name === 'string' ? preset.name.trim() : '';
        const content = typeof preset.content === 'string' ? preset.content : '';
        const authorsNote = typeof preset.authorsNote === 'string'
            ? preset.authorsNote
            : typeof preset.authors_note === 'string'
                ? preset.authors_note
                : typeof preset.authors_note?.content === 'string'
                    ? preset.authors_note.content
                    : '';
        if (!name && !content && !authorsNote)
            return null;
        const timestamp = now();
        return {
            id: String(preset.id || preset.identifier || `preset-${index}-${timestamp}`),
            name: name || `预设 ${index + 1}`,
            description: typeof preset.description === 'string' ? preset.description : '',
            content,
            authorsNote,
            worldInfo: toKeyList(preset.worldInfo ?? preset.world_info ?? preset.loreBooks),
            boundRegex: Array.isArray(preset.boundRegex)
                ? preset.boundRegex.map((item) => String(item)).filter(Boolean)
                : [],
            enabled: preset.enabled === undefined ? true : Boolean(preset.enabled),
            createdAt: Number(preset.createdAt) || timestamp,
            updatedAt: Number(preset.updatedAt) || timestamp,
        };
    }
    extract(data, filename) {
        const worldInfo = [];
        const presets = [];
        const pushWorldInfo = (items) => {
            // 兼容数组与酒馆的 { "0": {...}, "1": {...} } 对象形态
            toEntryArray(items).forEach((item, index) => {
                const normalized = this.normalizeWorldInfo(item, index);
                if (normalized && !worldInfo.some((existing) => existing.id === normalized.id)) {
                    worldInfo.push(normalized);
                }
            });
        };
        const pushPresets = (items) => {
            if (!Array.isArray(items))
                return;
            items.forEach((item, index) => {
                const normalized = this.normalizePreset(item, index);
                if (normalized)
                    presets.push(normalized);
            });
        };
        pushWorldInfo(data?.worldInfo);
        pushWorldInfo(data?.world_info);
        pushWorldInfo(data?.loreBooks);
        // SillyTavern 导出的世界书：顶层 entries 对象或 worldInfo 对象
        pushWorldInfo(data?.entries);
        pushPresets(data?.presets);
        // 酒馆预设文件：合并成一个预设并自动应用，不能拆成几百条空壳
        const tavern = parseTavernPreset(data, filename);
        if (tavern) {
            // 同一文件里若也带世界书，自动绑定到生成的预设（comment 优先，宽松匹配）
            tavern.preset.worldInfo = worldInfo.map((entry) => entry.comment || entry.id);
            return {
                worldInfo,
                presets: [tavern.preset],
                activePresetId: tavern.preset.id,
                tavern: tavern.info,
            };
        }
        if (Array.isArray(data?.prompts)) {
            data.prompts.forEach((item, index) => {
                const hasWorldFields = item?.keys || item?.keywords || item?.key || item?.world_info;
                if (hasWorldFields)
                    pushWorldInfo([item]);
                else
                    pushPresets([item]);
            });
        }
        return {
            worldInfo,
            presets,
            activePresetId: typeof data?.activePresetId === 'string' ? data.activePresetId : undefined,
        };
    }
    async initialize() {
        let raw = '';
        if (fs_1.default.existsSync(this.dataFile)) {
            raw = await fs_1.default.promises.readFile(this.dataFile, 'utf-8');
        }
        else {
            const legacy = path_1.default.resolve(this.root, 'data/chatluna-regex/rules.json');
            if (fs_1.default.existsSync(legacy)) {
                raw = await fs_1.default.promises.readFile(legacy, 'utf-8');
                this.logger.info(`已从旧版规则文件迁移世界书数据: ${legacy}`);
            }
        }
        if (raw) {
            try {
                const extracted = this.extract(JSON.parse(raw));
                extracted.worldInfo.forEach((entry) => this.worldInfo.set(entry.id, entry));
                extracted.presets.forEach((preset) => this.presets.set(preset.id, preset));
                this.activePresetId = extracted.activePresetId;
                this.logger.info(`已加载 ${this.worldInfo.size} 条世界书 / ${this.presets.size} 个预设`);
            }
            catch (error) {
                this.logger.warn('数据文件解析失败，将使用空数据:', error);
            }
        }
        if (!this.worldInfo.size && !this.presets.size)
            await this.save();
    }
    snapshot() {
        return {
            version: '2.0.0',
            worldInfo: Array.from(this.worldInfo.values()),
            presets: Array.from(this.presets.values()),
            activePresetId: this.activePresetId,
        };
    }
    async save() {
        await fs_1.default.promises.writeFile(this.dataFile, JSON.stringify(this.snapshot(), null, 2), 'utf-8');
    }
    exportData() {
        return this.snapshot();
    }
    async importData(payload, filename) {
        const extracted = this.extract(payload, filename);
        for (const entry of extracted.worldInfo) {
            const id = this.worldInfo.has(entry.id) ? `${entry.id}-${now()}` : entry.id;
            this.worldInfo.set(id, { ...entry, id });
        }
        for (const preset of extracted.presets) {
            const id = this.presets.has(preset.id) ? `${preset.id}-${now()}` : preset.id;
            this.presets.set(id, { ...preset, id });
        }
        if (extracted.activePresetId && this.presets.has(extracted.activePresetId)) {
            this.activePresetId = extracted.activePresetId;
        }
        await this.save();
        return {
            worldInfo: extracted.worldInfo.length,
            presets: extracted.presets.length,
            tavern: extracted.tavern,
        };
    }
    /**
     * 去掉完全重复的预设：名称、正文、作者注记、绑定世界书都相同才算重复，
     * 保留 updatedAt 最新的一条。当前激活的预设若被删，自动指向保留项。
     */
    async dedupePresets() {
        const groups = new Map();
        for (const preset of this.presets.values()) {
            const key = JSON.stringify([
                preset.name.trim(),
                preset.content,
                preset.authorsNote,
                [...preset.worldInfo].sort(),
            ]);
            const group = groups.get(key) || [];
            group.push(preset);
            groups.set(key, group);
        }
        let removed = 0;
        for (const group of groups.values()) {
            if (group.length < 2)
                continue;
            group.sort((a, b) => b.updatedAt - a.updatedAt);
            const keep = group[0];
            for (const dup of group.slice(1)) {
                this.presets.delete(dup.id);
                if (this.activePresetId === dup.id)
                    this.activePresetId = keep.id;
                removed++;
            }
        }
        if (removed)
            await this.save();
        return { removed, kept: this.presets.size };
    }
    /** 清空全部预设（用于修掉早期误导入产生的几百条空壳预设）。 */
    async clearPresets() {
        const count = this.presets.size;
        this.presets.clear();
        this.activePresetId = undefined;
        await this.save();
        return count;
    }
    getAllWorldInfo() {
        return Array.from(this.worldInfo.values()).sort((a, b) => a.order - b.order);
    }
    getWorldInfo(id) {
        return this.worldInfo.get(id);
    }
    async addWorldInfo(entry) {
        const timestamp = now();
        const created = { ...entry, createdAt: timestamp, updatedAt: timestamp };
        this.worldInfo.set(created.id, created);
        await this.save();
        return created;
    }
    async updateWorldInfo(id, updates) {
        const current = this.worldInfo.get(id);
        if (!current)
            return null;
        const updated = { ...current, ...updates, updatedAt: now() };
        this.worldInfo.set(id, updated);
        await this.save();
        return updated;
    }
    async deleteWorldInfo(id) {
        const removed = this.worldInfo.delete(id);
        if (removed) {
            this.presets.forEach((preset) => {
                preset.worldInfo = preset.worldInfo.filter((item) => item !== id);
            });
            await this.save();
        }
        return removed;
    }
    async reorderWorldInfo(orders) {
        orders.forEach(({ id, order }) => {
            const entry = this.worldInfo.get(id);
            if (entry)
                entry.order = Number(order) || 0;
        });
        await this.save();
    }
    getAllPresets() {
        return Array.from(this.presets.values());
    }
    getPreset(id) {
        return this.presets.get(id);
    }
    getActivePreset() {
        return this.activePresetId ? this.presets.get(this.activePresetId) : undefined;
    }
    async addPreset(preset) {
        const timestamp = now();
        const created = { ...preset, createdAt: timestamp, updatedAt: timestamp };
        this.presets.set(created.id, created);
        await this.save();
        return created;
    }
    async updatePreset(id, updates) {
        const current = this.presets.get(id);
        if (!current)
            return null;
        const updated = { ...current, ...updates, updatedAt: now() };
        this.presets.set(id, updated);
        await this.save();
        return updated;
    }
    async deletePreset(id) {
        const removed = this.presets.delete(id);
        if (removed && this.activePresetId === id)
            this.activePresetId = undefined;
        if (removed)
            await this.save();
        return removed;
    }
    async applyPreset(id) {
        const preset = this.presets.get(id);
        if (!preset)
            return null;
        this.activePresetId = id;
        await this.save();
        return preset;
    }
    async clearActivePreset() {
        this.activePresetId = undefined;
        await this.save();
    }
}
exports.LoreBookStorage = LoreBookStorage;
//# sourceMappingURL=storage.js.map