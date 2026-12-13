import type { FeaturePlugin } from '../types/config';
import { codeBlockPlugin } from './code-block';
import { timelinePlugin } from './timeline';

/**
 * 新功能插件注册清单（v0.12+ 迭代入口）
 * 后续新增功能（思考过程折叠、Mermaid 预览、Markdown 导出、快捷提示词等）
 * 请在 src/features/<feature-name>/ 下独立实现 FeaturePlugin 并在此注册。
 */
export const FEATURE_PLUGINS: readonly FeaturePlugin[] = [codeBlockPlugin, timelinePlugin];
