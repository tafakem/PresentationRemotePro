import type {
  NetworkInfoResponse,
  SessionState,
  StoredPresentation,
} from '../types/presentation';

export async function fetchNetworkInfo(): Promise<NetworkInfoResponse> {
  const res = await fetch('/api/network-info');
  if (!res.ok) {
    throw new Error('No se pudo obtener la información de red');
  }
  return res.json();
}

export async function fetchSessionState(code: string): Promise<SessionState> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(code.trim())}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Sesión no encontrada o expirada');
  }
  const data = await res.json();
  return data.state;
}

export async function createAndUploadSession(
  pres: StoredPresentation,
  options?: {
    preferredCode?: string;
    initialSlide?: number;
    onUploadProgress?: (uploaded: number, total: number) => void;
  }
): Promise<{ code: string; state: SessionState }> {
  const createRes = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      preferredCode: options?.preferredCode,
      initialSlide: options?.initialSlide ?? 0,
      presentation: {
        id: pres.id,
        name: pres.name,
        fileType: pres.fileType,
        slideCount: pres.slideCount,
        aspectRatio: pres.aspectRatio,
      },
    }),
  });

  if (!createRes.ok) {
    const body = await createRes.json().catch(() => ({}));
    throw new Error(body.error || 'No se pudo iniciar la sesión en el servidor');
  }

  const { code, state } = (await createRes.json()) as {
    code: string;
    state: SessionState;
  };

  // Upload slides in batches so initial slides are ready immediately
  const batchSize = 4;
  let uploaded = 0;

  for (let i = 0; i < pres.slides.length; i += batchSize) {
    const batch = pres.slides.slice(i, i + batchSize).map((s) => ({
      index: s.index,
      dataUrl: s.dataUrl,
      thumbDataUrl: s.thumbDataUrl,
    }));

    const uploadRes = await fetch(`/api/sessions/${encodeURIComponent(code)}/slides`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slides: batch }),
    });

    if (!uploadRes.ok) {
      throw new Error('Error al sincronizar diapositivas con el servidor');
    }

    uploaded += batch.length;
    options?.onUploadProgress?.(uploaded, pres.slides.length);
  }

  return { code, state };
}

export function getSlideImageUrl(code: string, index: number, version: number): string {
  return `/api/sessions/${encodeURIComponent(code)}/slide/${index}?v=${version}`;
}

export function getSlideThumbUrl(code: string, index: number, version: number): string {
  return `/api/sessions/${encodeURIComponent(code)}/thumb/${index}?v=${version}`;
}

export function buildJoinUrl(baseOrigin: string, code: string): string {
  const cleanOrigin = baseOrigin.replace(/\/$/, '');
  return `${cleanOrigin}/?mode=presenter&code=${encodeURIComponent(code)}`;
}
