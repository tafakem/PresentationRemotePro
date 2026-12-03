import type { SlideAsset } from '../types/presentation';
import { canvasToSlideUrls } from './slideImageHelper';

export async function parseImageFiles(
  files: File[],
  onProgress?: (current: number, total: number, label: string) => void
): Promise<{ slides: SlideAsset[]; aspectRatio: number }> {
  const sorted = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  const slides: SlideAsset[] = [];
  let aspectRatio = 16 / 9;

  for (let i = 0; i < sorted.length; i++) {
    const file = sorted[i];
    onProgress?.(i, sorted.length, `Procesando imagen ${i + 1} de ${sorted.length}...`);

    const bitmap = await createImageBitmap(file);
    try {
      if (i === 0 && bitmap.height > 0) {
        aspectRatio = bitmap.width / bitmap.height;
      }

      const maxDim = Math.max(bitmap.width, bitmap.height);
      const scale = maxDim > 1920 ? 1920 / maxDim : 1;
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo procesar la imagen.');
      }
      ctx.drawImage(bitmap, 0, 0, w, h);

      const { dataUrl, thumbDataUrl, width, height } = canvasToSlideUrls(canvas);
      slides.push({
        index: i,
        dataUrl,
        thumbDataUrl,
        width,
        height,
      });
    } finally {
      bitmap.close();
    }

    onProgress?.(i + 1, sorted.length, `Procesando imagen ${i + 1} de ${sorted.length}...`);
  }

  return { slides, aspectRatio };
}
