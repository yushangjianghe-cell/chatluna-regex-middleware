"use strict";
/**
 * OneBot / QQ 场景正文清洗。
 *
 * 世界书与预设经常从 SillyTavern 等平台导入，正文里混有 Markdown、
 * HTML、CQ 码、花括号宏等标记。这些标记一方面会干扰模型，另一方面
 * 会让模型在回复里模仿出 OneBot 无法正确渲染的格式。
 *
 * 这里在「注入前」把标记剥离，只保留可阅读的纯文字正文。
 * 策略是「去掉标记、保留文字」，不做整段删除，避免丢失设定语义。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPlainBody = toPlainBody;
const UNKNOWN_MACRO = /\{\{[^{}]*\}\}/g;
const CQ_CODE = /\[CQ:[^\]]*\]/g;
const HTML_TAG = /<[^>]*>/g;
const BR_TAG = /<br\s*\/?\s*>/gi;
const FENCE = /^\s*(```|~~~)[^\n]*$/gm;
const MD_IMAGE = /!\[([^\]]*)\]\([^)]*\)/g;
// 先剥嵌套链接 [[文本]](url)，再剥普通链接 [文本](url)，避免留下方括号
const MD_LINK_NESTED = /\[\[([^\]]*)\]\]\([^)]*\)/g;
const MD_LINK = /\[([^\]]*)\]\([^)]*\)/g;
// 常见的提示词方括号标记（保留普通正文里的方括号）
const BRACKET_TAG = /\[\/?(?:INST|SYS|SYSTEM|START|END|USER|ASSISTANT|IM_START|IM_END)\]/gi;
const BOLD = /(\*\*|__)([^*_]+?)\1/g;
const ITALIC = /(\*|_)([^*\n_]+?)\1/g;
const STRIKE = /~~([^~]+?)~~/g;
const INLINE_CODE = /`([^`]+)`/g;
const HEADING = /^\s{0,3}#{1,6}\s+/gm;
const QUOTE = /^\s{0,3}>\s?/gm;
const LIST = /^\s*(?:[-*+]|\d+[.)])\s+/gm;
const TABLE_DIVIDER = /^\s*\|?[\s:\-|]+\|?\s*$/gm;
const TABLE_EDGE = /^\s*\||\|\s*$/g;
/** 将一段富文本转为纯文字正文。 */
function toPlainBody(input) {
    if (!input)
        return '';
    let text = String(input);
    // OneBot 消息段（图片、@、表情等）
    text = text.replace(CQ_CODE, '');
    // 花括号宏：注释类直接丢弃，常见占位符转成人话，其余剥离标记
    text = text.replace(/\{\{\s*\/\/[^{}]*\}\}/g, '');
    text = text.replace(/\{\{\s*user\s*\}\}/gi, '用户');
    text = text.replace(/\{\{\s*char\s*\}\}/gi, '角色');
    text = text.replace(UNKNOWN_MACRO, '');
    // HTML：<br> 转换行，其余标签去壳留字（含 <START> 之类标记）
    text = text.replace(BR_TAG, '\n');
    text = text.replace(HTML_TAG, '');
    text = text.replace(BRACKET_TAG, '');
    // Markdown 图片/链接保留可读文字（先嵌套后普通）
    text = text.replace(MD_IMAGE, '$1');
    text = text.replace(MD_LINK_NESTED, '$1');
    text = text.replace(MD_LINK, '$1');
    // 代码围栏整行先去掉，再去行内代码，避免 ``` 被误当成一对反引号
    text = text.replace(FENCE, '');
    text = text.replace(BOLD, '$2');
    text = text.replace(ITALIC, '$2');
    text = text.replace(STRIKE, '$1');
    text = text.replace(INLINE_CODE, '$1');
    // 标题、引用、列表符号
    text = text.replace(HEADING, '');
    text = text.replace(QUOTE, '');
    text = text.replace(LIST, '');
    // 表格：删分隔行，竖线转空格
    text = text.replace(TABLE_DIVIDER, '');
    text = text.replace(TABLE_EDGE, '');
    text = text.replace(/\|/g, ' ');
    // 归一换行与空白
    text = text.replace(/\r\n?/g, '\n');
    text = text
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .join('\n');
    text = text.replace(/\n{3,}/g, '\n\n');
    return text.trim();
}
//# sourceMappingURL=sanitize.js.map