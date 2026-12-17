// PNG 绘制与编码（EXPORT_DESIGN §10.3 第二阶段/§10.4/§10.5）：逐片创建受限 Canvas、
// toBlob 编码后立即释放；图片只用页面已加载且探测可读的位图，不为导出请求外链，
// 跨域污染/超大/SVG 一律占位。取消经 AbortSignal 在分片间生效，无残留 Canvas/Blob。
import type { ConversationSnapshot, MessageRef } from '../../types/export';
import { resolveExportStyle, type ExportColors, type ResolvedExportStyle } from './appearance';
import { fontOf, planPng, PngLimitError, type PngLayoutOptions, type PngOp, type PngPlan, type PngShard, type PngTheme } from './layout';

export { PngLimitError };
/** 阅读长图色板（统一样式解析器的默认解析结果，与 v0.23 原值一致）。 */
export const PNG_PALETTES: Record<PngTheme, ExportColors> = {
  light: resolveExportStyle({}, { tone: 'light' }).colors,
  dark: resolveExportStyle({}, { tone: 'dark' }).colors,
};
const toneOf = (style: ResolvedExportStyle, tone: string): string => style.colors[tone] ?? style.colors.fg;
function fillOf(g: CanvasRenderingContext2D, style: ResolvedExportStyle, op: Extract<PngOp, { k: 'rect' | 'line' }>): string | CanvasGradient {
  if (!op.grad?.length || typeof g.createLinearGradient !== 'function') return toneOf(style, op.tone);
  const grad = g.createLinearGradient(op.x, 0, op.x + op.w, 0);
  const stops = op.grad;
  stops.forEach((tone, i) => { grad.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), toneOf(style, tone)); });
  return grad;
}

export interface HarvestedImages { bitmaps: Map<number, HTMLImageElement>; aspects: Map<number, number> }
/**
 * 从已选消息的已加载 <img> 中按 alt 队列匹配快照块级图片序号（与 layout 的 ord 计数一致：
 * 仅块级 image 块计数）。逐张在独立小探测 Canvas 验证可读（污染即抛错→占位），
 * 不发任何新请求；SVG/未加载/超大（>8192 边或 >1600 万像素）占位。
 */
export function harvestImages(refs: MessageRef[], snap: ConversationSnapshot): HarvestedImages {
  const queues = new Map<string, HTMLImageElement[]>();
  for (const ref of refs) for (const img of ref.element.querySelectorAll('img')) {
    if (img.closest('[data-mcb-actions]')) continue;
    const alt = (img.getAttribute('alt') ?? '').replace(/\s+/g, ' ').trim();
    queues.set(alt, [...(queues.get(alt) ?? []), img]);
  }
  const bitmaps = new Map<number, HTMLImageElement>(), aspects = new Map<number, number>();
  let ord = 0;
  const visit = (blocks: ConversationSnapshot['messages'][number]['blocks']): void => {
    for (const b of blocks) {
      if (b.kind === 'quote' || b.kind === 'callout') visit(b.blocks);
      else if (b.kind === 'list') b.items.forEach(visit);
      else if (b.kind === 'image') {
        const img = queues.get(b.alt)?.shift();
        if (img && readable(img)) { bitmaps.set(ord, img); aspects.set(ord, img.naturalWidth / img.naturalHeight); }
        ord++;
      }
    }
  };
  for (const m of snap.messages) visit(m.blocks);
  return { bitmaps, aspects };
}
function readable(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src;
  if (!img.complete || !img.naturalWidth || !img.naturalHeight) return false;
  if (img.naturalWidth > 8192 || img.naturalHeight > 8192 || img.naturalWidth * img.naturalHeight > 16_000_000) return false;
  if (/\.svg(?:[?#]|$)/i.test(src) || src.startsWith('data:image/svg')) return false;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1; probe.height = 1;
    const g = probe.getContext('2d');
    if (!g) return false;
    g.drawImage(img, 0, 0, 1, 1);
    g.getImageData(0, 0, 1, 1); // 跨域污染在此抛错，不可读资源不进正式 Canvas
    probe.width = 0; probe.height = 0;
    return true;
  } catch { return false; }
}

function drawShard(plan: PngPlan, shard: PngShard, bitmaps: ReadonlyMap<number, HTMLImageElement>, scale: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(plan.width * scale);
  canvas.height = Math.round(shard.height * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.scale(scale, scale);
  const style = plan.style;
  if (plan.backdrop && typeof g.createLinearGradient === 'function') {
    const grad = g.createLinearGradient(0, 0, plan.width, shard.height);
    plan.backdrop.grad.forEach((tone, i) => { grad.addColorStop(i / Math.max(1, plan.backdrop!.grad.length - 1), toneOf(style, tone)); });
    g.fillStyle = grad;
  } else g.fillStyle = style.colors.bg;
  g.fillRect(0, 0, plan.width, shard.height);
  g.textBaseline = 'alphabetic';
  for (const op of shard.ops) {
    if (op.k === 'rect') {
      if (op.stroke) { g.strokeStyle = toneOf(style, op.tone); g.lineWidth = 1.5; g.strokeRect(op.x, op.y, op.w, op.h); }
      else {
        g.fillStyle = fillOf(g, style, op);
        const r = Math.min(op.r ?? 0, op.h / 2, op.w / 2);
        const path = (): void => {
          g.beginPath();
          if (r > 0 && typeof g.roundRect === 'function') {
            const top = op.capTop === false ? 0 : r, bottom = op.capBottom === false ? 0 : r;
            g.roundRect(op.x, op.y, op.w, op.h, [top, top, bottom, bottom]);
          } else g.rect(op.x, op.y, op.w, op.h);
        };
        if (op.shadow) { g.shadowColor = 'rgba(0,0,0,0.18)'; g.shadowBlur = 20 * scale; g.shadowOffsetY = 6 * scale; }
        path(); g.fill();
        g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
        if (op.strokeTone) { g.strokeStyle = toneOf(style, op.strokeTone); g.lineWidth = 1.5; path(); g.stroke(); }
        if (op.hi && op.capTop !== false) { // 液态晶透镜面高光：仅真首段顶部内侧一线
          g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2 * scale; g.lineCap = 'round';
          g.beginPath(); g.moveTo(op.x + r * 0.8, op.y + 3 * scale); g.lineTo(op.x + op.w - r * 0.8, op.y + 3 * scale); g.stroke();
        }
      }
    } else if (op.k === 'line') {
      g.strokeStyle = fillOf(g, style, op); g.lineWidth = op.lw ?? 1.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(op.x, op.y); g.lineTo(op.x + op.w, op.y); g.stroke();
    } else if (op.k === 'image') {
      const img = bitmaps.get(op.ord);
      if (img) { try { g.drawImage(img, op.x, op.y, op.w, op.h); } catch { /* 绘制期失效则留空，alt 说明行仍在 */ } }
    } else {
      let x = op.x;
      for (const run of op.runs) {
        // hl=null 为默认高亮（须绘制），undefined 为未高亮；高亮优先于行内代码底色。
        if (run.hl !== undefined) {
          g.fillStyle = toneOf(style, run.hl ? `hl-${run.hl}` : 'hl');
          if (style.decor.highlight === 'marker') g.fillRect(x - 2, op.y - op.size * 0.6, run.w + 4, op.size * 0.8);
          else g.fillRect(x - 2, op.y - op.size * 0.92, run.w + 4, op.size * 1.28);
        } else if (run.mono) {
          g.fillStyle = toneOf(style, 'codeBg');
          g.fillRect(x - 2, op.y - op.size * 0.92, run.w + 4, op.size * 1.28);
        }
        g.font = fontOf(op.size, run, run.mono ? style.fonts.mono : style.fonts.body);
        g.fillStyle = toneOf(style, run.tone ?? (run.link ? 'accent' : op.tone));
        g.fillText(run.text, x, op.y);
        if (run.strike) {
          g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(1, op.size / 18);
          g.beginPath(); g.moveTo(x, op.y - op.size * 0.32); g.lineTo(x + run.w, op.y - op.size * 0.32); g.stroke();
        }
        x += run.w;
      }
    }
  }
  return canvas;
}
const encode = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => { try { canvas.toBlob(resolve, 'image/png'); } catch { resolve(null); } });

export interface PngResult { blobs: Blob[]; plan: PngPlan; error: string | null }
/**
 * 逐片绘制编码：同时只存活一张输出 Canvas；编码失败降尺寸重试一次，仍失败保留已生成分片
 * 并报 error（不静默丢尾）；累计 Blob 超限（桌面 32 MiB / 保守 16 MiB）明确中止并丢弃。
 * 取消抛 AbortError，调用方清理已交付的 objectURL。
 */
export async function generatePng(
  snap: ConversationSnapshot,
  opts: Omit<PngLayoutOptions, 'measure' | 'imageAspects'> & { bitmaps?: ReadonlyMap<number, HTMLImageElement>; aspects?: ReadonlyMap<number, number> },
  signal?: AbortSignal,
): Promise<PngResult> {
  const probe = document.createElement('canvas');
  const pg = probe.getContext('2d');
  if (!pg) throw new PngLimitError('当前浏览器无法创建 Canvas，无法生成长图，请改用 Markdown。');
  const measure = (text: string, size: number, bold: boolean, italic: boolean, mono: boolean, family?: string): number => {
    pg.font = fontOf(size, { bold, italic, mono }, family);
    return pg.measureText(text).width;
  };
  const plan = planPng(snap, { ...opts, measure, imageAspects: opts.aspects });
  probe.width = 0; probe.height = 0;
  const blobCap = (opts.conservative ? 16 : 32) * 1024 * 1024;
  const blobs: Blob[] = [];
  let total = 0, error: string | null = null;
  for (const shard of plan.shards) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    let blob: Blob | null = null;
    for (const scale of [1, 0.75]) {
      const canvas = drawShard(plan, shard, opts.bitmaps ?? new Map(), scale);
      blob = canvas ? await encode(canvas) : null;
      if (canvas) { canvas.width = 0; canvas.height = 0; } // 编码后立即释放像素缓冲
      if (blob) break;
    }
    if (!blob) { error = `第 ${blobs.length + 1} 张生成失败（浏览器资源不足），已保留前 ${blobs.length} 张；请改用更窄宽度或减少选择范围。`; break; }
    total += blob.size;
    if (total > blobCap) throw new PngLimitError(`长图文件总量超过 ${blobCap / 1024 / 1024} MiB 上限，未生成图片，请改选较小范围或改用更窄宽度。`);
    blobs.push(blob);
    if (plan.shards.length > 1) await new Promise((r) => { setTimeout(r, 0); }); // 分片间让出主线程并给取消机会
  }
  return { blobs, plan, error };
}
