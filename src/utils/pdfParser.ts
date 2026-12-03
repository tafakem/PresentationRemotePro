import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { SlideAsset } from '../types/presentation';
import { canvasToSlideUrls } from './slideImageHelper';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function parsePdfFile(
  file: File,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<{ slides: SlideAsset[]; aspectRatio: number }> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: buffer,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;

  if (totalPages === 0) {
    throw new Error('El archivo PDF no contiene páginas.');
  }

  const slides: SlideAsset[] = [];
  let baseAspectRatio = 16 / 9;

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(pageNum - 1, totalPages, `Renderizando página ${pageNum} de ${totalPages}...`);

    const page = await pdf.getPage(pageNum);
    const unscaledViewport = page.getViewport({ scale: 1 });
    if (pageNum === 1 && unscaledViewport.height > 0) {
      baseAspectRatio = unscaledViewport.width / unscaledViewport.height;
    }

    // Target max dimension ~1600px for crisp projector quality and fast mobile sync
    const maxDim = Math.max(unscaledViewport.width, unscaledViewport.height);
    const targetMax = 1600;
    const scale = Math.min(2.5, Math.max(1.2, targetMax / Math.max(1, maxDim)));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('No se pudo inicializar el lienzo de renderizado.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const { dataUrl, thumbDataUrl, width, height } = canvasToSlideUrls(canvas);
    slides.push({
      index: pageNum - 1,
      dataUrl,
      thumbDataUrl,
      width,
      height,
    });

    page.cleanup();
    onProgress?.(pageNum, totalPages, `Renderizando página ${pageNum} de ${totalPages}...`);
  }

  await pdf.cleanup();
  await loadingTask.destroy();
  return { slides, aspectRatio: baseAspectRatio };
}
