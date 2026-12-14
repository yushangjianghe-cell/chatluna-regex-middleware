import { Context, Schema } from 'koishi';
import type { Config as ConfigType } from './types';
export declare const name = "chatluna-lorebook";
export declare const inject: {
    required: string[];
    optional: string[];
};
export declare const schema: Schema<ConfigType>;
export declare const Config: Schema<ConfigType>;
export declare function apply(ctx: Context, config: ConfigType): void;
//# sourceMappingURL=index.d.ts.map