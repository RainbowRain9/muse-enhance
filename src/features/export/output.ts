// 文件下载与文本复制（EXPORT_DESIGN §14.2）：普通 Blob/剪贴板能力，不新增 grant/权限。
const encoder = new TextEncoder();
export const byteLength = (text: string): number => encoder.encode(text).length;

/** Blob + objectURL + 自有 a[download] 点击；延迟 revoke 防 Safari 下载未接管即失效。 */
export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.dataset.mcbGen = '1'; a.style.display = 'none';
  (document.body ?? document.documentElement).appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** 剪贴板写入；不可用/被拒返回 false，由 UI 回退只读文本框手动复制（不读剪贴板）。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch { return false; }
}

/** 已生成 Blob 逐片下载（PNG 分片）：objectURL 由调用方持有并在窗口关闭时 revoke。 */
export function downloadBlob(filename: string, blob: Blob): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.dataset.mcbGen = '1'; a.style.display = 'none';
  (document.body ?? document.documentElement).appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return url;
}
