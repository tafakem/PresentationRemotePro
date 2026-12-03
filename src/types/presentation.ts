export type PresentationFileType = 'pdf' | 'pptx' | 'images';

export interface SlideAsset {
  index: number;
  dataUrl: string;
  thumbDataUrl: string;
  width: number;
  height: number;
}

export interface StoredPresentation {
  id: string;
  name: string;
  fileType: PresentationFileType;
  fileSizeBytes: number;
  slideCount: number;
  aspectRatio: number; // width / height
  slides: SlideAsset[];
  createdAt: number;
  updatedAt: number;
}

export interface PresentationSummary {
  id: string;
  name: string;
  fileType: PresentationFileType;
  slideCount: number;
  aspectRatio: number;
  version: number;
}

export type TimerMode = 'stopwatch' | 'countdown';

export interface SyncTimerState {
  mode: TimerMode;
  durationSeconds: number; // used in countdown mode (default 600 = 10m)
  baseElapsedSeconds: number;
  running: boolean;
  startedAt: number | null; // epoch ms when started
  serverNow: number;
}

export interface SessionDevicePresence {
  projectors: number;
  presenters: number;
  viewers: number;
}

export interface SessionState {
  code: string;
  presentation: PresentationSummary;
  currentSlide: number;
  uploadedSlideCount: number;
  isBlackout: boolean;
  isPaused: boolean;
  isEnded: boolean;
  timer: SyncTimerState;
  devices: SessionDevicePresence;
  updatedAt: number;
}

export interface NetworkInfoResponse {
  lanIps: string[];
  port: number;
  appUrl: string | null;
}

export type AppViewMode = 'home' | 'projector' | 'presenter' | 'viewer' | 'connect';
