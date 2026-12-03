import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnnotationTool,
  LaserPoint,
  NormalizedPoint,
  SlideAnnotation,
} from '../types/presentation';

interface SlideStageProps {
  slideSrc: string;
  slideAlt: string;
  slideIndex: number;
  aspectRatio: number;
  annotations: SlideAnnotation[];
  remoteDraft: { slideIndex: number; annotation: SlideAnnotation } | null;
  remoteLaser: LaserPoint | null;
  interactive?: boolean;
  activeTool?: AnnotationTool;
  activeColor?: string;
  activeStrokeWidth?: number;
  onDraftAnnotation?: (slideIndex: number, annotation: SlideAnnotation) => void;
  onCommitAnnotation?: (slideIndex: number, annotation: SlideAnnotation) => void;
  onDeleteAnnotation?: (slideIndex: number, annotationId: string) => void;
  onLaserMove?: (slideIndex: number, x: number, y: number) => void;
  onLaserHide?: () => void;
  className?: string;
}

function createAnnotationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function distToSegmentSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) {
    return (px - x1) ** 2 + (py - y1) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

function hitTestAnnotation(
  ann: SlideAnnotation,
  vbX: number,
  vbY: number,
  vbW: number,
  vbH: number
): boolean {
  const pts = ann.points;
  if (pts.length === 0) return false;
  const threshold = Math.max(16, ann.strokeWidth * (ann.kind === 'highlighter' ? 2.2 : 1.8));
  const thresholdSq = threshold * threshold;

  if (ann.kind === 'pen' || ann.kind === 'highlighter') {
    if (pts.length === 1) {
      const p = pts[0];
      return (vbX - p.x * vbW) ** 2 + (vbY - p.y * vbH) ** 2 <= thresholdSq;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (
        distToSegmentSq(vbX, vbY, a.x * vbW, a.y * vbH, b.x * vbW, b.y * vbH) <=
        thresholdSq
      ) {
        return true;
      }
    }
    return false;
  }

  const p0 = pts[0];
  const p1 = pts[pts.length - 1];
  const x1 = p0.x * vbW;
  const y1 = p0.y * vbH;
  const x2 = p1.x * vbW;
  const y2 = p1.y * vbH;

  if (ann.kind === 'line' || ann.kind === 'arrow') {
    return distToSegmentSq(vbX, vbY, x1, y1, x2, y2) <= thresholdSq;
  }

  if (ann.kind === 'circle') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.max(4, Math.abs(x2 - x1) / 2);
    const ry = Math.max(4, Math.abs(y2 - y1) / 2);
    // Check proximity to ellipse perimeter
    const norm = Math.sqrt(((vbX - cx) / rx) ** 2 + ((vbY - cy) / ry) ** 2);
    const avgR = (rx + ry) / 2;
    const distFromEdge = Math.abs(norm - 1) * avgR;
    return distFromEdge <= threshold;
  }

  return false;
}

function buildSmoothPath(
  points: NormalizedPoint[],
  vbW: number,
  vbH: number
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const x = points[0].x * vbW;
    const y = points[0].y * vbH;
    return `M ${x.toFixed(1)} ${y.toFixed(1)} L ${(x + 0.1).toFixed(1)} ${(y + 0.1).toFixed(1)}`;
  }
  const first = points[0];
  let d = `M ${(first.x * vbW).toFixed(1)} ${(first.y * vbH).toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const next = points[i + 1];
    const midX = ((p.x + next.x) * 0.5 * vbW).toFixed(1);
    const midY = ((p.y + next.y) * 0.5 * vbH).toFixed(1);
    d += ` Q ${(p.x * vbW).toFixed(1)} ${(p.y * vbH).toFixed(1)} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last.x * vbW).toFixed(1)} ${(last.y * vbH).toFixed(1)}`;
  return d;
}

function renderAnnotationElement(
  ann: SlideAnnotation,
  vbW: number,
  vbH: number
) {
  const pts = ann.points;
  if (pts.length === 0) return null;

  if (ann.kind === 'pen') {
    return (
      <path
        key={ann.id}
        d={buildSmoothPath(pts, vbW, vbH)}
        stroke={ann.color}
        strokeWidth={ann.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    );
  }

  if (ann.kind === 'highlighter') {
    return (
      <path
        key={ann.id}
        d={buildSmoothPath(pts, vbW, vbH)}
        stroke={ann.color}
        strokeOpacity={0.38}
        strokeWidth={ann.strokeWidth * 3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    );
  }

  const p0 = pts[0];
  const p1 = pts[pts.length - 1];
  const x1 = p0.x * vbW;
  const y1 = p0.y * vbH;
  const x2 = p1.x * vbW;
  const y2 = p1.y * vbH;

  if (ann.kind === 'line') {
    return (
      <line
        key={ann.id}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={ann.color}
        strokeWidth={ann.strokeWidth}
        strokeLinecap="round"
      />
    );
  }

  if (ann.kind === 'arrow') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return null;
    const angle = Math.atan2(dy, dx);
    const headLen = Math.max(14, Math.min(34, ann.strokeWidth * 3.4));
    const headAngle = Math.PI / 6.5;

    const lineEndX = x2 - Math.cos(angle) * (headLen * 0.65);
    const lineEndY = y2 - Math.sin(angle) * (headLen * 0.65);

    const leftX = x2 - headLen * Math.cos(angle - headAngle);
    const leftY = y2 - headLen * Math.sin(angle - headAngle);
    const rightX = x2 - headLen * Math.cos(angle + headAngle);
    const rightY = y2 - headLen * Math.sin(angle + headAngle);

    return (
      <g key={ann.id}>
        <line
          x1={x1}
          y1={y1}
          x2={lineEndX}
          y2={lineEndY}
          stroke={ann.color}
          strokeWidth={ann.strokeWidth}
          strokeLinecap="round"
        />
        <polygon
          points={`${x2},${y2} ${leftX},${leftY} ${rightX},${rightY}`}
          fill={ann.color}
        />
      </g>
    );
  }

  if (ann.kind === 'circle') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.abs(x2 - x1) / 2;
    const ry = Math.abs(y2 - y1) / 2;
    return (
      <ellipse
        key={ann.id}
        cx={cx}
        cy={cy}
        rx={Math.max(1, rx)}
        ry={Math.max(1, ry)}
        stroke={ann.color}
        strokeWidth={ann.strokeWidth}
        fill="none"
      />
    );
  }

  return null;
}

export function SlideStage({
  slideSrc,
  slideAlt,
  slideIndex,
  aspectRatio,
  annotations,
  remoteDraft,
  remoteLaser,
  interactive = false,
  activeTool = 'cursor',
  activeColor = '#EF4444',
  activeStrokeWidth = 5,
  onDraftAnnotation,
  onCommitAnnotation,
  onDeleteAnnotation,
  onLaserMove,
  onLaserHide,
  className = '',
}: SlideStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);

  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);

  const [localDraft, setLocalDraft] = useState<SlideAnnotation | null>(null);
  const [localLaser, setLocalLaser] = useState<NormalizedPoint | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const erasedIdsRef = useRef<Set<string>>(new Set());
  const draftRef = useRef<SlideAnnotation | null>(null);

  // Measure outer viewport container for tight aspect-ratio fit (zero letterbox drift)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setContainerSize({ width: rect.width, height: rect.height });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset active drawing draft & local laser when switching slides or changing tool
  useEffect(() => {
    draftRef.current = null;
    setLocalDraft(null);
    activePointerIdRef.current = null;
    erasedIdsRef.current.clear();
  }, [slideIndex]);

  useEffect(() => {
    if (activeTool !== 'laser') {
      setLocalLaser(null);
      onLaserHide?.();
    }
    draftRef.current = null;
    setLocalDraft(null);
    activePointerIdRef.current = null;
    erasedIdsRef.current.clear();
  }, [activeTool, onLaserHide]);

  const effectiveRatio = naturalRatio && naturalRatio > 0 ? naturalRatio : aspectRatio || 16 / 9;

  const stageSize = useMemo(() => {
    const cw = containerSize.width;
    const ch = containerSize.height;
    if (cw <= 0 || ch <= 0) return null;

    let w = cw;
    let h = w / effectiveRatio;
    if (h > ch) {
      h = ch;
      w = h * effectiveRatio;
    }
    return {
      width: Math.max(1, Math.floor(w)),
      height: Math.max(1, Math.floor(h)),
    };
  }, [containerSize, effectiveRatio]);

  const vbWidth = 1000;
  const vbHeight = 1000 / effectiveRatio;

  const getNormalizedPoint = useCallback((clientX: number, clientY: number): NormalizedPoint | null => {
    const svg = overlayRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  }, []);

  const tryEraseAt = useCallback(
    (pt: NormalizedPoint) => {
      const vbX = pt.x * vbWidth;
      const vbY = pt.y * vbHeight;
      for (let i = annotations.length - 1; i >= 0; i--) {
        const ann = annotations[i];
        if (erasedIdsRef.current.has(ann.id)) continue;
        if (hitTestAnnotation(ann, vbX, vbY, vbWidth, vbHeight)) {
          erasedIdsRef.current.add(ann.id);
          onDeleteAnnotation?.(slideIndex, ann.id);
        }
      }
    },
    [annotations, vbWidth, vbHeight, onDeleteAnnotation, slideIndex]
  );

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || activeTool === 'cursor') return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    e.stopPropagation();

    if (activeTool === 'laser') {
      activePointerIdRef.current = e.pointerId;
      setLocalLaser(pt);
      onLaserMove?.(slideIndex, pt.x, pt.y);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    if (activeTool === 'eraser') {
      erasedIdsRef.current.clear();
      tryEraseAt(pt);
      return;
    }

    const kind = activeTool;
    const newDraft: SlideAnnotation = {
      id: createAnnotationId(),
      kind,
      color: activeColor,
      strokeWidth: activeStrokeWidth,
      points: kind === 'pen' || kind === 'highlighter' ? [pt] : [pt, pt],
    };

    draftRef.current = newDraft;
    setLocalDraft(newDraft);
    onDraftAnnotation?.(slideIndex, newDraft);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || activeTool === 'cursor') return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (activeTool === 'laser') {
      // Allow hover tracking with mouse AND active drag tracking with touch/pen
      if (e.pointerType === 'mouse' || activePointerIdRef.current === e.pointerId) {
        setLocalLaser(pt);
        onLaserMove?.(slideIndex, pt.x, pt.y);
      }
      return;
    }

    if (activePointerIdRef.current !== e.pointerId) return;

    if (activeTool === 'eraser') {
      tryEraseAt(pt);
      return;
    }

    const current = draftRef.current;
    if (!current) return;

    let nextPoints: NormalizedPoint[];
    if (current.kind === 'pen' || current.kind === 'highlighter') {
      const last = current.points[current.points.length - 1];
      const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
      if (dist < 0.0025) return;
      nextPoints = [...current.points, pt];
    } else {
      nextPoints = [current.points[0], pt];
    }

    const updated: SlideAnnotation = {
      ...current,
      points: nextPoints,
    };

    draftRef.current = updated;
    setLocalDraft(updated);
    onDraftAnnotation?.(slideIndex, updated);
  };

  const finishStroke = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || activeTool === 'cursor') return;

    if (activeTool === 'laser') {
      if (e.pointerType !== 'mouse' || e.type === 'pointerleave') {
        activePointerIdRef.current = null;
        setLocalLaser(null);
        onLaserHide?.();
      }
      return;
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointerIdRef.current = null;

    if (activeTool === 'eraser') {
      erasedIdsRef.current.clear();
      return;
    }

    const finished = draftRef.current;
    draftRef.current = null;
    setLocalDraft(null);

    if (!finished) return;

    // Ignore accidental zero-length clicks for geometric shapes
    if (
      finished.kind === 'line' ||
      finished.kind === 'arrow' ||
      finished.kind === 'circle'
    ) {
      const p0 = finished.points[0];
      const p1 = finished.points[finished.points.length - 1];
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.004) {
        return;
      }
    }

    onCommitAnnotation?.(slideIndex, finished);
  };

  const activeLaser =
    localLaser !== null
      ? { point: localLaser, isLocal: true }
      : remoteLaser && remoteLaser.slideIndex === slideIndex
        ? { point: { x: remoteLaser.x, y: remoteLaser.y }, isLocal: false }
        : null;

  const isToolInteractive = interactive && activeTool !== 'cursor';
  const visibleRemoteDraft =
    remoteDraft && remoteDraft.slideIndex === slideIndex ? remoteDraft.annotation : null;

  const cursorStyle =
    !isToolInteractive
      ? 'auto'
      : activeTool === 'laser'
        ? 'none'
        : activeTool === 'eraser'
          ? 'cell'
          : 'crosshair';

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden ${className}`}
    >
      <div
        className="relative overflow-hidden"
        style={
          stageSize
            ? { width: stageSize.width, height: stageSize.height }
            : { width: '100%', height: '100%' }
        }
      >
        <img
          src={slideSrc}
          alt={slideAlt}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalRatio(img.naturalWidth / img.naturalHeight);
            }
          }}
          className="w-full h-full object-contain block select-none"
          draggable={false}
        />

        {/* Resolution-independent SVG Annotation Layer */}
        <svg
          ref={overlayRef}
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          preserveAspectRatio="none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
          style={{
            touchAction: isToolInteractive ? 'none' : 'auto',
            cursor: cursorStyle,
          }}
          className={`absolute inset-0 w-full h-full z-10 ${
            isToolInteractive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {annotations.map((ann) => renderAnnotationElement(ann, vbWidth, vbHeight))}
          {visibleRemoteDraft && renderAnnotationElement(visibleRemoteDraft, vbWidth, vbHeight)}
          {localDraft && renderAnnotationElement(localDraft, vbWidth, vbHeight)}
        </svg>

        {/* PowerPoint-style Luminous Red Laser Pointer */}
        {activeLaser && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${activeLaser.point.x * 100}%`,
              top: `${activeLaser.point.y * 100}%`,
              transition: activeLaser.isLocal ? 'none' : 'left 35ms linear, top 35ms linear',
            }}
          >
            <div className="relative flex items-center justify-center">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-red-500/35 blur-[4px]" />
              <div className="absolute w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-red-500 shadow-[0_0_10px_3px_rgba(239,68,68,0.95),0_0_22px_7px_rgba(239,68,68,0.55)] flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-white/95" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
