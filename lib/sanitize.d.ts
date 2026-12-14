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
/** 将一段富文本转为纯文字正文。 */
export declare function toPlainBody(input: string | undefined | null): string;
//# sourceMappingURL=sanitize.d.ts.map