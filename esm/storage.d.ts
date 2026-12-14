import { Logger } from 'koishi';
import type { LoreBookData, Preset, WorldInfoEntry } from './types';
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
    importData(payload: any): Promise<{
        worldInfo: number;
        presets: number;
    }>;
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