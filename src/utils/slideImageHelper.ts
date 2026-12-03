export function canvasToSlideUrls(
  sourceCanvas: HTMLCanvasElement,
  thumbMaxWidth = 360
): { dataUrl: string; thumbDataUrl: string; width: number; height: number } {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;

  // Use WebP when supported for crisp quality & smaller transfer, fallback to JPEG
  const dataUrl = sourceCanvas.toDataURL('image/webp', 0.88);
  const finalDataUrl = dataUrl.startsWith('data:image/webp')
    ? dataUrl
    : sourceCanvas.toDataURL('image/jpeg', 0.88);

  const scale = Math.min(1, thumbMaxWidth / Math.max(1, width));
  const thumbW = Math.max(1, Math.round(width * scale));
  const thumbH = Math.max(1, Math.round(height * scale));

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const ctx = thumbCanvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, thumbW, thumbH);
  }

  const rawThumb = thumbCanvas.toDataURL('image/webp', 0.72);
  const thumbDataUrl = rawThumb.startsWith('data:image/webp')
    ? rawThumb
    : thumbCanvas.toDataURL('image/jpeg', 0.75);

  return { dataUrl: finalDataUrl, thumbDataUrl, width, height };
}

export function cleanFileTitle(filename: string): string {
  return filename.replace(/\.(pdf|pptx|png|jpe?g|webp)$/i, '').trim() || 'Presentación';
}
