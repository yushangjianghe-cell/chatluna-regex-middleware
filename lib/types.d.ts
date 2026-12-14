export type InsertPosition = 'default' | 'before_char_defs' | 'after_char_defs' | 'before_example_messages' | 'after_example_messages';
export interface WorldInfoEntry {
    id: string;
    keys: string[];
    content: string;
    enabled: boolean;
    caseSensitive: boolean;
    constant: boolean;
    order: number;
    insertPosition: InsertPosition;
    scanDepth?: number;
    recursiveScan?: boolean;
    maxRecursionDepth?: number;
    /** 酒馆条目备注（comment），仅用于界面识别 */
    comment?: string;
    /** 触发概率 0-100，配合 useProbability；未启用或 100 表示必定触发 */
    probability?: number;
    useProbability?: boolean;
    /** 条目级完整词匹配，覆盖全局配置 */
    matchWholeWord?: boolean;
    createdAt: number;
    updatedAt: number;
}
export interface Preset {
    id: string;
    name: string;
    description: string;
    /** 预设正文，作为常驻世界书注入 */
    content: string;
    /** 作者注记正文，注入到 ChatLuna 的 authors_note 管线 */
    authorsNote: string;
    worldInfo: string[];
    enabled: boolean;
    createdAt: number;
    updatedAt: number;
}
export interface LoreBookData {
    version: string;
    worldInfo: WorldInfoEntry[];
    presets: Preset[];
    activePresetId?: string;
}
export interface Config {
    enabled: boolean;
    dataFile: string;
    injectLoreBooks: boolean;
    injectAuthorsNote: boolean;
    scanDepth: number;
    recursiveScan: boolean;
    maxRecursionDepth: number;
    matchWholeWord: boolean;
    /** 注入前清洗预设与世界书正文，只保留 OneBot 可渲染的纯文字 */
    sanitizeForOneBot: boolean;
    debug: boolean;
}
//# sourceMappingURL=types.d.ts.map