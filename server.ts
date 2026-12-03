import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import os from 'os';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import type {
  LaserPoint,
  PresentationSummary,
  SessionState,
  SlideAnnotation,
  TimerMode,
} from './src/types/presentation.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const CACHE_ROOT = path.resolve('/tmp', 'prp-sessions');

if (!fs.existsSync(CACHE_ROOT)) {
  fs.mkdirSync(CACHE_ROOT, { recursive: true });
}

interface StoredSlideBuffers {
  fullPath: string;
  thumbPath: string;
  mimeType: string;
  thumbMimeType: string;
}

interface InternalSession {
  code: string;
  presentation: PresentationSummary;
  currentSlide: number;
  isBlackout: boolean;
  isPaused: boolean;
  isEnded: boolean;
  timer: {
    mode: TimerMode;
    durationSeconds: number;
    baseElapsedSeconds: number;
    running: boolean;
    startedAt: number | null;
  };
  slides: Map<number, StoredSlideBuffers>;
  annotations: Record<number, SlideAnnotation[]>;
  projectors: Set<string>;
  presenters: Set<string>;
  viewers: Set<string>;
  updatedAt: number;
}

const sessions = new Map<string, InternalSession>();

function generatePairingCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    if (!sessions.has(code)) return code;
  }
  return Date.now().toString().slice(-6);
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Formato de imagen de diapositiva inválido');
  }
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

function getExtensionFromMime(mime: string): string {
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('png')) return 'png';
  return 'jpg';
}

function toPublicSessionState(session: InternalSession): SessionState {
  return {
    code: session.code,
    presentation: session.presentation,
    currentSlide: session.currentSlide,
    uploadedSlideCount: session.slides.size,
    isBlackout: session.isBlackout,
    isPaused: session.isPaused,
    isEnded: session.isEnded,
    timer: {
      mode: session.timer.mode,
      durationSeconds: session.timer.durationSeconds,
      baseElapsedSeconds: session.timer.baseElapsedSeconds,
      running: session.timer.running,
      startedAt: session.timer.startedAt,
      serverNow: Date.now(),
    },
    devices: {
      projectors: session.projectors.size,
      presenters: session.presenters.size,
      viewers: session.viewers.size,
    },
    annotations: session.annotations,
    updatedAt: session.updatedAt,
  };
}

function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    const ifaceList = nets[name];
    if (!ifaceList) continue;
    for (const net of ifaceList) {
      if (
        net.family === 'IPv4' &&
        !net.internal &&
        !net.address.startsWith('169.254.')
      ) {
        ips.push(net.address);
      }
    }
  }
  // Prioritize private LAN ranges (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  return ips.sort((a, b) => {
    const score = (ip: string) => {
      if (ip.startsWith('192.168.')) return 0;
      if (ip.startsWith('10.')) return 1;
      if (ip.startsWith('172.')) return 2;
      return 3;
    };
    return score(a) - score(b);
  });
}

function saveSessionMetadata(session: InternalSession) {
  const dir = path.join(CACHE_ROOT, session.code);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const metaPath = path.join(dir, 'meta.json');
  const serializable = {
    code: session.code,
    presentation: session.presentation,
    currentSlide: session.currentSlide,
    isBlackout: session.isBlackout,
    isPaused: session.isPaused,
    isEnded: session.isEnded,
    timer: session.timer,
    annotations: session.annotations,
    updatedAt: session.updatedAt,
  };
  fs.writeFileSync(metaPath, JSON.stringify(serializable));
}

function loadCachedSessions() {
  if (!fs.existsSync(CACHE_ROOT)) return;
  const entries = fs.readdirSync(CACHE_ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const code = entry.name;
    const dir = path.join(CACHE_ROOT, code);
    const metaPath = path.join(dir, 'meta.json');
    if (!fs.existsSync(metaPath)) continue;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      const slides = new Map<number, StoredSlideBuffers>();
      const files = fs.readdirSync(dir);
      for (const f of files) {
        const slideMatch = /^slide_(\d+)\.(jpg|png|webp)$/.exec(f);
        if (slideMatch) {
          const idx = Number(slideMatch[1]);
          const ext = slideMatch[2];
          const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
          const thumbCandidates = ['webp', 'jpg', 'png']
            .map((e) => ({ path: path.join(dir, `thumb_${idx}.${e}`), ext: e }))
            .find((c) => fs.existsSync(c.path));
          slides.set(idx, {
            fullPath: path.join(dir, f),
            thumbPath: thumbCandidates ? thumbCandidates.path : path.join(dir, f),
            mimeType: mime,
            thumbMimeType: thumbCandidates
              ? thumbCandidates.ext === 'png'
                ? 'image/png'
                : thumbCandidates.ext === 'webp'
                  ? 'image/webp'
                  : 'image/jpeg'
              : mime,
          });
        }
      }
      sessions.set(code, {
        code,
        presentation: meta.presentation,
        currentSlide: meta.currentSlide || 0,
        isBlackout: Boolean(meta.isBlackout),
        isPaused: Boolean(meta.isPaused),
        isEnded: Boolean(meta.isEnded),
        timer: meta.timer || {
          mode: 'stopwatch',
          durationSeconds: 600,
          baseElapsedSeconds: 0,
          running: false,
          startedAt: null,
        },
        slides,
        annotations: meta.annotations || {},
        projectors: new Set(),
        presenters: new Set(),
        viewers: new Set(),
        updatedAt: meta.updatedAt || Date.now(),
      });
    } catch {
      // Ignore corrupt cache entries
    }
  }
}

async function startServer() {
  loadCachedSessions();

  const app = express();
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingTimeout: 20000,
    pingInterval: 8000,
  });

  app.use(express.json({ limit: '64mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeSessions: sessions.size });
  });

  app.get('/api/network-info', (_req, res) => {
    res.json({
      lanIps: getLanIPv4Addresses(),
      port: PORT,
      appUrl: process.env.APP_URL || null,
    });
  });

  app.post('/api/sessions', (req, res) => {
    try {
      const { presentation, preferredCode, initialSlide } = req.body as {
        presentation?: Omit<PresentationSummary, 'version'>;
        preferredCode?: string;
        initialSlide?: number;
      };

      if (!presentation || !presentation.name || !presentation.slideCount) {
        res.status(400).json({ error: 'Datos de presentación incompletos' });
        return;
      }

      const safeInitialSlide =
        typeof initialSlide === 'number' &&
        Number.isInteger(initialSlide) &&
        initialSlide >= 0 &&
        initialSlide < presentation.slideCount
          ? initialSlide
          : 0;

      const existing =
        preferredCode && sessions.has(preferredCode)
          ? sessions.get(preferredCode)!
          : null;

      const code = existing ? existing.code : generatePairingCode();
      const sessionDir = path.join(CACHE_ROOT, code);
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }

      const nextVersion = existing ? existing.presentation.version + 1 : 1;
      const session: InternalSession = existing
        ? {
            ...existing,
            presentation: {
              ...presentation,
              version: nextVersion,
            },
            currentSlide: safeInitialSlide,
            isBlackout: false,
            isPaused: false,
            isEnded: false,
            slides: new Map(),
            annotations: {},
            updatedAt: Date.now(),
          }
        : {
            code,
            presentation: {
              ...presentation,
              version: 1,
            },
            currentSlide: safeInitialSlide,
            isBlackout: false,
            isPaused: false,
            isEnded: false,
            timer: {
              mode: 'stopwatch',
              durationSeconds: 600,
              baseElapsedSeconds: 0,
              running: false,
              startedAt: null,
            },
            slides: new Map(),
            annotations: {},
            projectors: new Set(),
            presenters: new Set(),
            viewers: new Set(),
            updatedAt: Date.now(),
          };

      sessions.set(code, session);
      saveSessionMetadata(session);

      if (existing) {
        io.to(code).emit('session:state', toPublicSessionState(session));
      }

      res.json({
        code,
        state: toPublicSessionState(session),
      });
    } catch (err) {
      console.error('Error creating session:', err);
      res.status(500).json({ error: 'No se pudo crear la sesión en el servidor' });
    }
  });

  app.post('/api/sessions/:code/slides', (req, res) => {
    const { code } = req.params;
    const session = sessions.get(code);
    if (!session) {
      res.status(404).json({ error: 'Sesión no encontrada' });
      return;
    }

    try {
      const { slides } = req.body as {
        slides: Array<{ index: number; dataUrl: string; thumbDataUrl?: string }>;
      };

      if (!Array.isArray(slides)) {
        res.status(400).json({ error: 'Arreglo de diapositivas inválido' });
        return;
      }

      const dir = path.join(CACHE_ROOT, code);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      for (const item of slides) {
        const full = decodeDataUrl(item.dataUrl);
        const fullExt = getExtensionFromMime(full.mimeType);
        const fullPath = path.join(dir, `slide_${item.index}.${fullExt}`);
        fs.writeFileSync(fullPath, full.buffer);

        let thumbPath = fullPath;
        let thumbMimeType = full.mimeType;
        if (item.thumbDataUrl) {
          const thumb = decodeDataUrl(item.thumbDataUrl);
          const thumbExt = getExtensionFromMime(thumb.mimeType);
          thumbPath = path.join(dir, `thumb_${item.index}.${thumbExt}`);
          fs.writeFileSync(thumbPath, thumb.buffer);
          thumbMimeType = thumb.mimeType;
        }

        session.slides.set(item.index, {
          fullPath,
          thumbPath,
          mimeType: full.mimeType,
          thumbMimeType,
        });
      }

      session.updatedAt = Date.now();
      saveSessionMetadata(session);

      io.to(code).emit('session:slides-progress', {
        uploadedSlideCount: session.slides.size,
        totalSlides: session.presentation.slideCount,
        version: session.presentation.version,
      });

      res.json({
        ok: true,
        uploadedSlideCount: session.slides.size,
      });
    } catch (err) {
      console.error('Error uploading slides:', err);
      res.status(500).json({ error: 'Error al guardar las diapositivas' });
    }
  });

  app.get('/api/sessions/:code', (req, res) => {
    const session = sessions.get(req.params.code);
    if (!session) {
      res.status(404).json({ error: 'Sesión no encontrada o expirada' });
      return;
    }
    res.json({ state: toPublicSessionState(session) });
  });

  app.get('/api/sessions/:code/slide/:index', (req, res) => {
    const session = sessions.get(req.params.code);
    const index = Number(req.params.index);
    if (!session || Number.isNaN(index)) {
      res.status(404).send('Slide not found');
      return;
    }
    const entry = session.slides.get(index);
    if (!entry || !fs.existsSync(entry.fullPath)) {
      res.status(404).send('Slide image not ready');
      return;
    }
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(entry.fullPath);
  });

  app.get('/api/sessions/:code/thumb/:index', (req, res) => {
    const session = sessions.get(req.params.code);
    const index = Number(req.params.index);
    if (!session || Number.isNaN(index)) {
      res.status(404).send('Thumbnail not found');
      return;
    }
    const entry = session.slides.get(index);
    if (!entry || !fs.existsSync(entry.thumbPath)) {
      res.status(404).send('Thumbnail image not ready');
      return;
    }
    res.setHeader('Content-Type', entry.thumbMimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(entry.thumbPath);
  });

  // Socket.IO Real-Time Synchronization
  io.on('connection', (socket: Socket) => {
    let joinedCode: string | null = null;
    let joinedRole: 'projector' | 'presenter' | 'viewer' | null = null;

    const broadcastState = (session: InternalSession) => {
      session.updatedAt = Date.now();
      saveSessionMetadata(session);
      io.to(session.code).emit('session:state', toPublicSessionState(session));
    };

    const leaveCurrentRoom = () => {
      if (!joinedCode || !joinedRole) return;
      const session = sessions.get(joinedCode);
      if (session) {
        if (joinedRole === 'projector') session.projectors.delete(socket.id);
        if (joinedRole === 'presenter') session.presenters.delete(socket.id);
        if (joinedRole === 'viewer') session.viewers.delete(socket.id);
        io.to(session.code).emit('session:state', toPublicSessionState(session));
      }
      socket.leave(joinedCode);
      joinedCode = null;
      joinedRole = null;
    };

    socket.on(
      'session:join',
      (payload: { code: string; role: 'projector' | 'presenter' | 'viewer' }) => {
        const cleanCode = (payload?.code || '').trim();
        const role =
          payload?.role === 'projector'
            ? 'projector'
            : payload?.role === 'viewer'
              ? 'viewer'
              : 'presenter';
        const session = sessions.get(cleanCode);

        if (!session) {
          socket.emit('session:error', {
            message: 'Código de sesión no encontrado. Verifica el código en el proyector.',
          });
          return;
        }

        if (joinedCode && joinedCode !== cleanCode) {
          leaveCurrentRoom();
        }

        joinedCode = cleanCode;
        joinedRole = role;
        socket.join(cleanCode);

        if (role === 'projector') {
          session.projectors.add(socket.id);
        } else if (role === 'viewer') {
          session.viewers.add(socket.id);
        } else {
          session.presenters.add(socket.id);
        }

        io.to(cleanCode).emit('session:state', toPublicSessionState(session));
      }
    );

    socket.on('session:leave', () => {
      leaveCurrentRoom();
    });

    socket.on('slide:next', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      const maxIndex = Math.max(0, session.presentation.slideCount - 1);
      if (session.currentSlide < maxIndex) {
        session.currentSlide += 1;
        session.isEnded = false;
        io.to(session.code).emit('laser:hide');
        broadcastState(session);
      }
    });

    socket.on('slide:prev', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      if (session.currentSlide > 0) {
        session.currentSlide -= 1;
        session.isEnded = false;
        io.to(session.code).emit('laser:hide');
        broadcastState(session);
      }
    });

    socket.on('slide:first', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.currentSlide = 0;
      session.isEnded = false;
      io.to(session.code).emit('laser:hide');
      broadcastState(session);
    });

    socket.on('slide:last', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.currentSlide = Math.max(0, session.presentation.slideCount - 1);
      session.isEnded = false;
      io.to(session.code).emit('laser:hide');
      broadcastState(session);
    });

    socket.on('slide:goto', (payload: { index: number }) => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      const idx = Number(payload?.index);
      if (
        Number.isInteger(idx) &&
        idx >= 0 &&
        idx < session.presentation.slideCount
      ) {
        session.currentSlide = idx;
        session.isEnded = false;
        io.to(session.code).emit('laser:hide');
        broadcastState(session);
      }
    });

    socket.on('presentation:blackout', (payload?: { enabled?: boolean }) => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.isBlackout =
        typeof payload?.enabled === 'boolean'
          ? payload.enabled
          : !session.isBlackout;
      broadcastState(session);
    });

    socket.on('presentation:pause', (payload?: { paused?: boolean }) => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.isPaused =
        typeof payload?.paused === 'boolean'
          ? payload.paused
          : !session.isPaused;
      broadcastState(session);
    });

    socket.on('presentation:end', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.isEnded = true;
      session.isPaused = false;
      session.isBlackout = false;
      if (session.timer.running && session.timer.startedAt !== null) {
        session.timer.baseElapsedSeconds +=
          (Date.now() - session.timer.startedAt) / 1000;
        session.timer.running = false;
        session.timer.startedAt = null;
      }
      io.to(session.code).emit('laser:hide');
      broadcastState(session);
    });

    socket.on('presentation:resume', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;
      session.isEnded = false;
      session.isPaused = false;
      session.isBlackout = false;
      broadcastState(session);
    });

    socket.on(
      'timer:control',
      (payload: {
        action: 'start' | 'pause' | 'reset' | 'configure';
        mode?: TimerMode;
        durationSeconds?: number;
      }) => {
        if (!joinedCode || joinedRole === 'viewer') return;
        const session = sessions.get(joinedCode);
        if (!session) return;

        const now = Date.now();
        const t = session.timer;

        switch (payload?.action) {
          case 'start': {
            if (!t.running) {
              t.running = true;
              t.startedAt = now;
            }
            break;
          }
          case 'pause': {
            if (t.running && t.startedAt !== null) {
              t.baseElapsedSeconds += (now - t.startedAt) / 1000;
              t.running = false;
              t.startedAt = null;
            }
            break;
          }
          case 'reset': {
            t.baseElapsedSeconds = 0;
            t.startedAt = t.running ? now : null;
            break;
          }
          case 'configure': {
            if (payload.mode === 'stopwatch' || payload.mode === 'countdown') {
              t.mode = payload.mode;
            }
            if (
              typeof payload.durationSeconds === 'number' &&
              payload.durationSeconds > 0
            ) {
              t.durationSeconds = Math.min(36000, Math.round(payload.durationSeconds));
            }
            t.baseElapsedSeconds = 0;
            t.running = false;
            t.startedAt = null;
            break;
          }
        }

        broadcastState(session);
      }
    );

    // Real-time annotations & laser pointer
    socket.on(
      'annotation:draft',
      (payload: { slideIndex: number; annotation: SlideAnnotation }) => {
        if (!joinedCode || joinedRole === 'viewer') return;
        if (!payload || typeof payload.slideIndex !== 'number' || !payload.annotation) {
          return;
        }
        socket.to(joinedCode).emit('annotation:draft', payload);
      }
    );

    socket.on(
      'annotation:commit',
      (payload: { slideIndex: number; annotation: SlideAnnotation }) => {
        if (!joinedCode || joinedRole === 'viewer') return;
        const session = sessions.get(joinedCode);
        if (!session) return;

        const idx = Number(payload?.slideIndex);
        const ann = payload?.annotation;
        if (
          !Number.isInteger(idx) ||
          idx < 0 ||
          idx >= session.presentation.slideCount ||
          !ann ||
          !ann.id ||
          !Array.isArray(ann.points) ||
          ann.points.length === 0
        ) {
          return;
        }

        const existing = session.annotations[idx] || [];
        if (!existing.some((item) => item.id === ann.id)) {
          session.annotations[idx] = [...existing, ann];
          session.updatedAt = Date.now();
          saveSessionMetadata(session);
        }

        io.to(joinedCode).emit('annotation:committed', {
          slideIndex: idx,
          annotation: ann,
        });
      }
    );

    socket.on(
      'annotation:delete',
      (payload: { slideIndex: number; annotationId: string }) => {
        if (!joinedCode || joinedRole === 'viewer') return;
        const session = sessions.get(joinedCode);
        if (!session) return;

        const idx = Number(payload?.slideIndex);
        const id = payload?.annotationId;
        if (!Number.isInteger(idx) || !id) return;

        const list = session.annotations[idx];
        if (list && list.length > 0) {
          const nextList = list.filter((item) => item.id !== id);
          if (nextList.length !== list.length) {
            session.annotations[idx] = nextList;
            session.updatedAt = Date.now();
            saveSessionMetadata(session);
          }
        }

        io.to(joinedCode).emit('annotation:deleted', {
          slideIndex: idx,
          annotationId: id,
        });
      }
    );

    socket.on('annotation:clear', (payload: { slideIndex: number }) => {
      if (!joinedCode || joinedRole === 'viewer') return;
      const session = sessions.get(joinedCode);
      if (!session) return;

      const idx = Number(payload?.slideIndex);
      if (!Number.isInteger(idx) || idx < 0) return;

      if (session.annotations[idx] && session.annotations[idx].length > 0) {
        session.annotations[idx] = [];
        session.updatedAt = Date.now();
        saveSessionMetadata(session);
      }

      io.to(joinedCode).emit('annotation:cleared', { slideIndex: idx });
    });

    socket.on('laser:move', (payload: LaserPoint) => {
      if (!joinedCode || joinedRole === 'viewer') return;
      if (
        !payload ||
        typeof payload.slideIndex !== 'number' ||
        typeof payload.x !== 'number' ||
        typeof payload.y !== 'number'
      ) {
        return;
      }
      socket.to(joinedCode).emit('laser:move', payload);
    });

    socket.on('laser:hide', () => {
      if (!joinedCode || joinedRole === 'viewer') return;
      socket.to(joinedCode).emit('laser:hide');
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use((req, res, next) => {
      if (
        req.path === '/' ||
        req.path === '/index.html' ||
        req.path === '/src/index.css' ||
        req.path === '/sw.js' ||
        req.path === '/dev-sw.js' ||
        req.path === '/manifest.webmanifest'
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Presentation Remote Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
