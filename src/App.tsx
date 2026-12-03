import { useCallback, useEffect, useState } from 'react';
import type {
  AppViewMode,
  SessionState,
  StoredPresentation,
} from './types/presentation';
import {
  deletePresentationLocal,
  getAllPresentationsLocal,
  savePresentationLocal,
} from './utils/storage';
import { loadPresentationFromFiles } from './utils/presentationLoader';
import { createAndUploadSession, fetchSessionState } from './services/sessionApi';
import { HomeView } from './components/HomeView';
import { ProjectorView } from './components/ProjectorView';
import { PresenterView } from './components/PresenterView';
import { ConnectView } from './components/ConnectView';
import { SlideDeckModal } from './components/SlideDeckModal';
import { PublicViewerView } from './components/PublicViewerView';

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('home');
  const [presentations, setPresentations] = useState<StoredPresentation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewDeck, setPreviewDeck] = useState<StoredPresentation | null>(null);

  const [parsingState, setParsingState] = useState<{
    active: boolean;
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [syncingState, setSyncingState] = useState<{
    active: boolean;
    current: number;
    total: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectInitialError, setConnectInitialError] = useState<string | null>(null);

  const [projectorSession, setProjectorSession] = useState<{
    code: string;
    initialState: SessionState;
    localPresentation: StoredPresentation;
  } | null>(null);

  const [presenterSession, setPresenterSession] = useState<{
    code: string;
    initialState: SessionState;
  } | null>(null);

  const [viewerSession, setViewerSession] = useState<{
    code: string;
    initialState: SessionState;
  } | null>(null);

  // Load saved presentations from IndexedDB + inspect URL params for QR direct join
  useEffect(() => {
    getAllPresentationsLocal()
      .then((list) => {
        setPresentations(list);
        if (list.length > 0) setSelectedId(list[0].id);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('code');

    if (mode === 'presenter' && code) {
      fetchSessionState(code)
        .then((state) => {
          setPresenterSession({ code, initialState: state });
          setViewMode('presenter');
        })
        .catch((err) => {
          setConnectInitialError(
            err instanceof Error
              ? err.message
              : 'La sesión del código QR no está disponible.'
          );
          setViewMode('connect');
        });
    } else if (mode === 'viewer' && code) {
      fetchSessionState(code)
        .then((state) => {
          setViewerSession({ code, initialState: state });
          setViewMode('viewer');
        })
        .catch((err) => {
          setConnectInitialError(
            err instanceof Error
              ? err.message
              : 'La sesión para espectadores no está disponible.'
          );
          setViewMode('connect');
        });
    } else if (mode === 'connect') {
      setViewMode('connect');
    }
  }, []);

  const handleUploadFiles = useCallback(
    async (files: FileList | File[], replaceId?: string) => {
      setErrorMessage(null);
      setParsingState({
        active: true,
        current: 0,
        total: 1,
        label: 'Analizando archivo...',
      });

      try {
        const parsed = await loadPresentationFromFiles(files, undefined, (current, total, label) => {
          setParsingState({ active: true, current, total, label });
        });

        const finalPres: StoredPresentation = replaceId
          ? {
              ...parsed,
              id: replaceId,
              createdAt:
                presentations.find((p) => p.id === replaceId)?.createdAt || parsed.createdAt,
            }
          : parsed;

        await savePresentationLocal(finalPres);
        const updatedList = await getAllPresentationsLocal();
        setPresentations(updatedList);
        setSelectedId(finalPres.id);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'No se pudo procesar el archivo.'
        );
      } finally {
        setParsingState(null);
      }
    },
    [presentations]
  );

  const handleDeletePresentation = useCallback(
    async (id: string) => {
      await deletePresentationLocal(id);
      const updatedList = await getAllPresentationsLocal();
      setPresentations(updatedList);
      if (selectedId === id) {
        setSelectedId(updatedList[0]?.id || null);
      }
    },
    [selectedId]
  );

  const handleStartProjector = useCallback(
    async (presentation: StoredPresentation, startIndex = 0) => {
      setErrorMessage(null);
      setPreviewDeck(null);
      setSyncingState({
        active: true,
        current: 0,
        total: presentation.slideCount,
      });

      try {
        const { code, state } = await createAndUploadSession(presentation, {
          initialSlide: startIndex,
          onUploadProgress: (uploaded, total) => {
            setSyncingState({ active: true, current: uploaded, total });
          },
        });

        setProjectorSession({
          code,
          initialState: state,
          localPresentation: presentation,
        });
        setViewMode('projector');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar la sesión del proyector.'
        );
      } finally {
        setSyncingState(null);
      }
    },
    []
  );

  const handleExitToHome = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (window.location.search) {
      window.history.replaceState({}, '', '/');
    }
    setProjectorSession(null);
    setPresenterSession(null);
    setConnectInitialError(null);
    setViewMode('home');
  }, []);

  if (viewMode === 'projector' && projectorSession) {
    return (
      <ProjectorView
        code={projectorSession.code}
        initialState={projectorSession.initialState}
        localPresentation={projectorSession.localPresentation}
        onExit={handleExitToHome}
      />
    );
  }

  if (viewMode === 'presenter' && presenterSession) {
    return (
      <PresenterView
        code={presenterSession.code}
        initialState={presenterSession.initialState}
        onExit={handleExitToHome}
      />
    );
  }

  if (viewMode === 'viewer' && viewerSession) {
    return (
      <PublicViewerView
        code={viewerSession.code}
        initialState={viewerSession.initialState}
        onExit={handleExitToHome}
      />
    );
  }

  if (viewMode === 'connect') {
    return (
      <ConnectView
        initialError={connectInitialError}
        onBack={handleExitToHome}
        onConnected={(code, state) => {
          setPresenterSession({ code, initialState: state });
          setViewMode('presenter');
        }}
      />
    );
  }

  return (
    <>
      <HomeView
        presentations={presentations}
        selectedPresentationId={selectedId}
        parsingState={parsingState}
        syncingState={syncingState}
        errorMessage={errorMessage}
        onDismissError={() => setErrorMessage(null)}
        onSelectPresentation={setSelectedId}
        onUploadFiles={handleUploadFiles}
        onStartProjector={handleStartProjector}
        onOpenDeckPreview={setPreviewDeck}
        onDeletePresentation={handleDeletePresentation}
        onOpenConnect={() => {
          setConnectInitialError(null);
          setViewMode('connect');
        }}
      />

      {previewDeck && (
        <SlideDeckModal
          presentation={previewDeck}
          onClose={() => setPreviewDeck(null)}
          onPresentFromSlide={handleStartProjector}
        />
      )}
    </>
  );
}
