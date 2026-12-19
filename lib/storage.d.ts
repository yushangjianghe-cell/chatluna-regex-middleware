import { Logger } from 'koishi';
import type { LoreBookData, Preset, WorldInfoEntry } from './types';
export interface TavernImportInfo {
    presetName: string;
    blockCount: number;
    totalLength: number;
    skippedEmpty: number;
}
export declare class LoreBookStorage {
    private root;
    private logger;
    private worldInfo;
    private presets;
    private activePresetId;
    readonly dataFile: string;
    constructor(root: string, logger: Logger, dataFile?: string);
    private normalizeWorldInfo;
    private normalizePreset;
    private extract;
    initialize(): Promise<void>;
    private snapshot;
    save(): Promise<void>;
    exportData(): LoreBookData;
    importData(payload: any, filename?: string): Promise<{
        worldInfo: number;
        presets: number;
        tavern?: TavernImportInfo;
    }>;
    /**
     * 去掉完全重复的预设：名称、正文、作者注记、绑定世界书都相同才算重复，
     * 保留 updatedAt 最新的一条。当前激活的预设若被删，自动指向保留项。
     */
    dedupePresets(): Promise<{
        removed: number;
        kept: number;
    }>;
    /** 清空全部预设（用于修掉早期误导入产生的几百条空壳预设）。 */
    clearPresets(): Promise<number>;
    getAllWorldInfo(): WorldInfoEntry[];
    getWorldInfo(id: string): WorldInfoEntry | undefined;
    addWorldInfo(entry: Omit<WorldInfoEntry, 'createdAt' | 'updatedAt'>): Promise<WorldInfoEntry>;
    updateWorldInfo(id: string, updates: Partial<Omit<WorldInfoEntry, 'id' | 'createdAt'>>): Promise<WorldInfoEntry | null>;
    deleteWorldInfo(id: string): Promise<boolean>;
    reorderWorldInfo(orders: {
        id: string;
        order: number;
    }[]): Promise<void>;
    getAllPresets(): Preset[];
    getPreset(id: string): Preset | undefined;
    getActivePreset(): Preset | undefined;
    addPreset(preset: Omit<Preset, 'createdAt' | 'updatedAt'>): Promise<Preset>;
    updatePreset(id: string, updates: Partial<Omit<Preset, 'id' | 'createdAt'>>): Promise<Preset | null>;
    deletePreset(id: string): Promise<boolean>;
    applyPreset(id: string): Promise<Preset | null>;
    clearActivePreset(): Promise<void>;
}
//# sourceMappingURL=storage.d.ts.map