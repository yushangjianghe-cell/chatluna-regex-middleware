import type { Logger } from 'koishi';
import type { Config, RuntimeState } from './types';
export declare const PLUGIN_VERSION = "2.0.1";
export declare const LOG_PREFIX = "[lorebook]";
export declare function createRuntime(): RuntimeState;
export interface LogSink {
    /** normal 及以上输出，Koishi 默认日志等级即可见 */
    info(message: string): void;
    /** 仅 verbose 输出 */
    verbose(message: string): void;
    /** 无论级别都输出 */
    warn(message: string, ...args: any[]): void;
}
export declare function createLogSink(logger: Logger, config: Config): LogSink;
/** 截断长文本，避免日志刷屏 */
export declare function preview(text: string, limit?: number): string;
export declare function ago(timestamp?: number): string;
//# sourceMappingURL=diagnostics.d.ts.map