import { useCallback, useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import type { DrawingColor, DrawingToolMode, LaserPointerPosition, PathStroke, Point } from '../types/drawing';

interface UseSlideAnnotationsOptions {
  socket: Socket | null;
  code: string | null;
  currentSlide: number;
}

export function useSlideAnnotations({ socket, code, currentSlide }: UseSlideAnnotationsOptions) {
  const [toolMode, setToolMode] = useState<DrawingToolMode>('cursor');
  const [color, setColor] = useState<DrawingColor>('#EF4444');
  const [size, setSize] = useState<number>(4);
  const [strokes, setStrokes] = useState<PathStroke[]>([]);
  const [remoteLaser, setRemoteLaser] = useState<LaserPointerPosition | null>(null);

  const isDrawingRef = useRef(false);
  const currentPathRef = useRef<Point[]>([]);

  // Listen to remote drawing events
  useEffect(() => {
    if (!socket) return;

    const onStrokeAdded = (stroke: PathStroke) => {
      setStrokes((prev) => [...prev, stroke]);
    };

    const onStrokesCleared = (payload: { slideIndex?: number }) => {
      if (typeof payload?.slideIndex === 'number') {
        setStrokes((prev) => prev.filter((s) => s.slideIndex !== payload.slideIndex));
      } else {
        setStrokes([]);
      }
    };

    const onLaserMove = (pos: LaserPointerPosition | null) => {
      setRemoteLaser(pos);
    };

    const onAllStrokes = (all: PathStroke[]) => {
      if (Array.isArray(all)) setStrokes(all);
    };

    socket.on('annotation:stroke', onStrokeAdded);
    socket.on('annotation:clear', onStrokesCleared);
    socket.on('annotation:laser', onLaserMove);
    socket.on('annotation:all', onAllStrokes);

    return () => {
      socket.off('annotation:stroke', onStrokeAdded);
      socket.off('annotation:clear', onStrokesCleared);
      socket.off('annotation:laser', onLaserMove);
      socket.off('annotation:all', onAllStrokes);
    };
  }, [socket]);

  const addStroke = useCallback(
    (stroke: PathStroke) => {
      setStrokes((prev) => [...prev, stroke]);
      socket?.emit('annotation:stroke', { code, stroke });
    },
    [socket, code]
  );

  const clearSlideAnnotations = useCallback(
    (slideIndex: number) => {
      setStrokes((prev) => prev.filter((s) => s.slideIndex !== slideIndex));
      socket?.emit('annotation:clear', { code, slideIndex });
    },
    [socket, code]
  );

  const updateLaser = useCallback(
    (pos: LaserPointerPosition | null) => {
      setRemoteLaser(pos);
      socket?.emit('annotation:laser', { code, pos });
    },
    [socket, code]
  );

  return {
    toolMode,
    setToolMode,
    color,
    setColor,
    size,
    setSize,
    strokes,
    remoteLaser,
    addStroke,
    clearSlideAnnotations,
    updateLaser,
    isDrawingRef,
    currentPathRef,
  };
}
