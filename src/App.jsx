import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import CameraSection from './components/CameraSection';
import InfoPanel from './components/InfoPanel';
import { useAppState } from './hooks/useAppState';
import { DetectionService } from './services/DetectionService';
import { CameraService } from './services/CameraService';
import { RootFactsService } from './services/RootFactsService';
import { TONE_CONFIG, isValidDetection } from './utils/config';
import { getCameraErrorMessage, logError } from './utils/common';

function App() {
  const { state, actions } = useAppState();
  const detectionCleanupRef = useRef(null);
  const isRunningRef = useRef(false);
  const servicesRef = useRef(null);
  const initializedRef = useRef(false);
  const sessionIdRef = useRef(0);
  const [currentTone, setCurrentTone] = useState(TONE_CONFIG.defaultTone);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (initializedRef.current) return undefined;
    initializedRef.current = true;

    const services = {
      detector: new DetectionService(),
      camera: new CameraService(),
      generator: new RootFactsService()
    };
    servicesRef.current = services;
    actions.setServices(services);

    (async () => {
      try {
        actions.setModelStatus('Memuat Model Visi... 0%');
        await services.detector.loadModel((fraction) =>
          actions.setModelStatus(`Memuat Model Visi... ${Math.round(fraction * 100)}%`)
        );

        actions.setModelStatus('Memuat Model Bahasa... 0%');
        await services.generator.loadModel((fraction) =>
          actions.setModelStatus(`Memuat Model Bahasa... ${Math.round(fraction * 100)}%`)
        );

        actions.setModelStatus('Model AI Siap');
      } catch (error) {
        logError('Inisialisasi model gagal', error);
        actions.setModelStatus('Model AI Gagal Dimuat');
        actions.setError(error.message);
      }
    })();

    return () => {
      isRunningRef.current = false;
      detectionCleanupRef.current?.();
      services.camera.stopCamera();
    };
  }, [actions]);

  // Menghentikan kamera & loop deteksi. invalidateSession memutus fun fact yang masih diproses
  // agar tidak menimpa scan berikutnya; dipakai saat pengguna menekan Stop secara manual.
  const stopScanning = useCallback(({ resetResults = false, invalidateSession = false } = {}) => {
    const { camera } = servicesRef.current;
    isRunningRef.current = false;
    detectionCleanupRef.current?.();
    detectionCleanupRef.current = null;
    camera.stopCamera();
    actions.setRunning(false);
    if (invalidateSession) sessionIdRef.current += 1;
    if (resetResults) actions.resetResults();
  }, [actions]);

  const startDetectionLoop = useCallback((sessionId) => {
    const { detector, camera, generator } = servicesRef.current;
    let timerId = null;

    const requestFunFact = (vegetableName) => {
      actions.setFunFactData(null);
      generator
        .generateFacts(vegetableName)
        .then((fact) => {
          if (sessionIdRef.current === sessionId) actions.setFunFactData(fact ?? 'error');
        })
        .catch((error) => {
          logError('Gagal menghasilkan fun fact', error);
          if (sessionIdRef.current === sessionId) actions.setFunFactData('error');
        });
    };

    const tick = async () => {
      if (!isRunningRef.current) return;

      try {
        if (camera.isReady() && !generator.isGenerating) {
          const frame = camera.captureFrame(detector.config.imageSize);
          const result = frame ? await detector.predict(frame) : null;

          if (isRunningRef.current && isValidDetection(result)) {
            actions.setDetectionResult(result);
            actions.setAppState('result');
            requestFunFact(result.className);
            // Berhenti setelah satu deteksi valid: kamera dimatikan agar objek baru tidak
            // memicu generate ulang sebelum fun fact sebelumnya sempat terbaca pengguna.
            stopScanning();
            return;
          }
        }
      } catch (error) {
        logError('Siklus deteksi gagal', error);
      }

      if (isRunningRef.current) {
        timerId = setTimeout(tick, camera.getFrameInterval());
      }
    };

    tick();

    return () => {
      clearTimeout(timerId);
    };
  }, [actions, stopScanning]);

  const handleToggleCamera = useCallback(async () => {
    const { camera } = servicesRef.current;

    if (isRunningRef.current) {
      stopScanning({ resetResults: true, invalidateSession: true });
      return;
    }

    try {
      actions.resetResults();
      await camera.startCamera();
      isRunningRef.current = true;
      actions.setRunning(true);
      actions.setAppState('analyzing');
      sessionIdRef.current += 1;
      detectionCleanupRef.current = startDetectionLoop(sessionIdRef.current);
    } catch (error) {
      logError('Kamera gagal dimulai', error);
      isRunningRef.current = false;
      actions.setRunning(false);
      actions.setError(getCameraErrorMessage(error));
    }
  }, [actions, startDetectionLoop, stopScanning]);

  const handleToneChange = useCallback(
    (tone) => {
      const { generator } = servicesRef.current;
      setCurrentTone(generator.setTone(tone));

      if (state.detectionResult) {
        actions.setFunFactData(null);
        generator
          .generateFacts(state.detectionResult.className)
          .then((fact) => actions.setFunFactData(fact ?? 'error'))
          .catch((error) => {
            logError('Gagal menghasilkan ulang fun fact', error);
            actions.setFunFactData('error');
          });
      }
    },
    [actions, state.detectionResult]
  );

  const handleCopyFact = useCallback(async () => {
    const { funFactData } = state;
    if (!funFactData || funFactData === 'error') return;

    try {
      await navigator.clipboard.writeText(funFactData);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (error) {
      logError('Gagal menyalin ke papan klip', error);
      actions.setError('Gagal menyalin fakta ke papan klip');
    }
  }, [actions, state]);

  return (
    <div className="app-container">
      <Header modelStatus={state.modelStatus} />

      <main className="main-content">
        <CameraSection
          isRunning={state.isRunning}
          onToggleCamera={handleToggleCamera}
          onToneChange={handleToneChange}
          services={state.services}
          modelStatus={state.modelStatus}
          error={state.error}
          currentTone={currentTone}
        />

        <InfoPanel
          appState={state.appState}
          detectionResult={state.detectionResult}
          funFactData={state.funFactData}
          error={state.error}
          isCopied={isCopied}
          onCopyFact={handleCopyFact}
        />
      </main>

      <footer className="footer">
        <p>Powered by TensorFlow.js & Transformers.js</p>
      </footer>

      {state.error && (
        <div style={{
          position: 'fixed',
          bottom: '1rem',
          left: '50%',
          transform: 'translateX(-50%)',
          maxWidth: '380px',
          padding: '0.875rem 1rem',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 'var(--radius-md)',
          color: '#991b1b',
          fontSize: '0.8125rem',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          zIndex: 1000
        }}>
          <strong>Error:</strong> {state.error}
          <button
            onClick={() => actions.setError(null)}
            style={{
              marginLeft: 'auto',
              background: 'transparent',
              border: 'none',
              fontSize: '1.25rem',
              cursor: 'pointer',
              color: '#991b1b',
              padding: 0,
              lineHeight: 1
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
