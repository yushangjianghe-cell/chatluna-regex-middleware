"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOG_PREFIX = exports.PLUGIN_VERSION = void 0;
exports.createRuntime = createRuntime;
exports.createLogSink = createLogSink;
exports.preview = preview;
exports.ago = ago;
exports.PLUGIN_VERSION = '2.0.1';
exports.LOG_PREFIX = '[lorebook]';
function createRuntime() {
    return {
        version: exports.PLUGIN_VERSION,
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
function createLogSink(logger, config) {
    // 配置读取是动态的，set-config 改日志级别后立即生效
    const currentLevel = () => config.logLevel || 'normal';
    return {
        info(message) {
            if (currentLevel() !== 'quiet')
                logger.info(`${exports.LOG_PREFIX} ${message}`);
        },
        verbose(message) {
            if (currentLevel() === 'verbose')
                logger.info(`${exports.LOG_PREFIX} ${message}`);
        },
        warn(message, ...args) {
            logger.warn(`${exports.LOG_PREFIX} ${message}`, ...args);
        },
    };
}
/** 截断长文本，避免日志刷屏 */
function preview(text, limit = 80) {
    if (!text)
        return '';
    const flat = text.replace(/\s+/g, ' ').trim();
    if (flat.length <= limit)
        return flat;
    return `${flat.slice(0, limit)}…(${flat.length} 字)`;
}
function ago(timestamp) {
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