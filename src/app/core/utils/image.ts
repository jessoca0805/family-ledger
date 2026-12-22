/** 裁切範圍：中心點（佔圖片寬高的比例 0–1）與放大倍率（1 = 短邊剛好填滿） */
export interface SquareCrop {
  cx: number;
  cy: number;
  zoom: number;
}

/** 把裁切範圍換成原圖上的正方形（像素），並確保不超出圖片 */
export function cropRect(w: number, h: number, c: SquareCrop): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h) / Math.max(1, c.zoom);
  const sx = Math.min(w - side, Math.max(0, c.cx * w - side / 2));
  const sy = Math.min(h - side, Math.max(0, c.cy * h - side / 2));
  return { sx, sy, side };
}

/**
 * 依使用者選的範圍裁成正方形小圖，回傳 JPEG data URL。
 * 手機原圖動輒數 MB，縮小後約 10–30 KB，才放得進 localStorage。
 */
export async function cropSquareThumbnail(file: Blob, crop: SquareCrop, size = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('不是圖片檔');
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, side } = cropRect(bitmap.width, bitmap.height, crop);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器不支援圖片處理');
    // 透明 PNG 的背景補成白色，避免轉 JPEG 後變黑
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bitmap.close();
  }
}

/**
 * 問題回報的截圖：等比例縮到最長邊 max px，轉成 JPEG data URL（約 40–90 KB），
 * 才放得進 localStorage 與雲端文件。
 */
export async function toScreenshot(file: Blob, max = 900): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('不是圖片檔');

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器不支援圖片處理');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.65);
  } finally {
    bitmap.close();
  }
}
