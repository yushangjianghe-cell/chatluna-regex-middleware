import type { Logger } from 'koishi';
import type { Config, RuntimeState } from './types';
import type { LoreBookStorage } from './storage';
import { type LogSink } from './diagnostics';
/** 按配置决定是否清洗正文，只保留 OneBot 可正确渲染的纯文字。 */
export declare function prepareBody(text: string | undefined, config: Config): string;
export declare function messageText(message: any): string;
export declare function isWordChar(char: string): boolean;
export declare function containsKeyword(text: string, keyword: string, caseSensitive: boolean, wholeWord: boolean): boolean;
export declare function registerLoreBookBridge(ctx: any, config: Config, storage: LoreBookStorage, logger: Logger, sink?: LogSink, runtime?: RuntimeState): void;
//# sourceMappingURL=lorebook.d.ts.map