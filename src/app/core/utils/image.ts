/**
 * 把使用者上傳的照片置中裁成正方形並縮小，回傳 JPEG data URL。
 * 手機原圖動輒數 MB，縮小後約 10–30 KB，才放得進 localStorage。
 */
export async function toSquareThumbnail(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('不是圖片檔');

  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器不支援圖片處理');
    // 透明 PNG 的背景補成白色，避免轉 JPEG 後變黑
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bitmap.close();
  }
}
