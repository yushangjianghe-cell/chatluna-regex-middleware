export const PLUGIN_VERSION = '2.0.4';
export const LOG_PREFIX = '[lorebook]';
export function createRuntime() {
    return {
        version: PLUGIN_VERSION,
        startedAt: Date.now(),
        chatCount: 0,
        injectionCount: 0,
        lastInjectedBooks: 0,
        lastInjectedAuthorsNote: false,
        lastScanMessages: 0,
        lastCandidateEntries: 0,
        lastMatchedBooks: 0,
    };
}
export function createLogSink(logger, config) {
    // 配置读取是动态的，set-config 改日志级别后立即生效
    const currentLevel = () => config.logLevel || 'normal';
    return {
        info(message) {
            if (currentLevel() !== 'quiet')
                logger.info(`${LOG_PREFIX} ${message}`);
        },
        verbose(message) {
            if (currentLevel() === 'verbose')
                logger.info(`${LOG_PREFIX} ${message}`);
        },
        warn(message, ...args) {
            logger.warn(`${LOG_PREFIX} ${message}`, ...args);
        },
    };
}
/** 截断长文本，避免日志刷屏 */
export function preview(text, limit = 80) {
    if (!text)
        return '';
    const flat = text.replace(/\s+/g, ' ').trim();
    if (flat.length <= limit)
        return flat;
    return `${flat.slice(0, limit)}…(${flat.length} 字)`;
}
export function ago(timestamp) {
    if (!timestamp)
        return '从未';
    const seconds = Math.round((Date.now() - timestamp) / 1000);
    if (seconds < 60)
        return `${seconds} 秒前`;
    if (seconds < 3600)
        return `${Math.round(seconds / 60)} 分钟前`;
    return `${Math.round(seconds / 3600)} 小时前`;
}
//# sourceMappingURL=diagnostics.js.map