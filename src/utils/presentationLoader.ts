import type { PresentationFileType, StoredPresentation } from '../types/presentation';
import { parsePdfFile } from './pdfParser';
import { parsePptxFile } from './pptxParser';
import { parseImageFiles } from './imageParser';
import { cleanFileTitle } from './slideImageHelper';

export async function loadPresentationFromFiles(
  fileList: FileList | File[],
  customTitle?: string,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<StoredPresentation> {
  const files = Array.from(fileList);
  if (files.length === 0) {
    throw new Error('No se seleccionó ningún archivo.');
  }

  const first = files[0];
  const lower = first.name.toLowerCase();

  let fileType: PresentationFileType;
  let parsed: { slides: StoredPresentation['slides']; aspectRatio: number };
  let totalSize = 0;

  if (lower.endsWith('.pdf') || first.type === 'application/pdf') {
    fileType = 'pdf';
    totalSize = first.size;
    parsed = await parsePdfFile(first, onProgress);
  } else if (
    lower.endsWith('.pptx') ||
    first.type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    fileType = 'pptx';
    totalSize = first.size;
    parsed = await parsePptxFile(first, onProgress);
  } else if (
    files.every((f) => /\.(jpe?g|png|webp)$/i.test(f.name) || f.type.startsWith('image/'))
  ) {
    fileType = 'images';
    totalSize = files.reduce((acc, f) => acc + f.size, 0);
    parsed = await parseImageFiles(files, onProgress);
  } else if (lower.endsWith('.ppt')) {
    throw new Error(
      'El formato binario antiguo (.ppt) no es compatible directamente en el navegador. Guárdalo como .pptx o .pdf e inténtalo nuevamente.'
    );
  } else {
    throw new Error(
      'Formato de archivo no compatible. Usa archivos PDF, PowerPoint (.pptx) o imágenes (JPG / PNG).'
    );
  }

  if (parsed.slides.length === 0) {
    throw new Error('No se pudieron extraer diapositivas del archivo seleccionado.');
  }

  const now = Date.now();
  const title =
    customTitle?.trim() ||
    (fileType === 'images' && files.length > 1
      ? `${cleanFileTitle(first.name)} (+${files.length - 1})`
      : cleanFileTitle(first.name));

  return {
    id: `pres_${now}_${Math.random().toString(36).slice(2, 8)}`,
    name: title,
    fileType,
    fileSizeBytes: totalSize,
    slideCount: parsed.slides.length,
    aspectRatio: parsed.aspectRatio,
    slides: parsed.slides,
    createdAt: now,
    updatedAt: now,
  };
}
