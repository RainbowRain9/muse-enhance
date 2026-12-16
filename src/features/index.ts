import type { FeaturePlugin } from '../types/config';
import { approvalPlugin } from './auto-approve';
import { codeBlockPlugin } from './code-block';
import { mdPreviewPlugin } from './md-preview';
import { timelinePlugin } from './timeline';

export const FEATURE_PLUGINS: readonly FeaturePlugin[] = [mdPreviewPlugin, codeBlockPlugin, timelinePlugin, approvalPlugin];
