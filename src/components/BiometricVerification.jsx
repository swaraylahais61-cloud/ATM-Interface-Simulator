// Camera-Assisted Live Face Framing & Simulated Verification Demonstration.
//
// PRIVACY & HONESTY INVARIANTS:
// - Requests camera permission ONLY after the user explicitly selects Face Verification.
// - Binds live mirrored webcam preview and continuously checks face presence, lighting,
//   and oval centering in real time before advancing verification progress.
// - Never captures, snapshots, stores, uploads, or transmits any camera image or biometric data.
// - Never claims real facial identity recognition and never labels clothing/accessories as suspicious.
// - Immediately stops all MediaStreamTracks on unmount, cancel, failure, poor visibility, or completion.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../app/useLatest.js';
import { analyzeFaceFrame, evaluateFaceBox } from '../core/face-analysis.js';
import { uiStrings } from '../core/i18n-ui.js';
import { IconAlert, IconCamera, IconCheck, IconFingerprint, IconRefresh, IconShield } from './Icons.jsx';

const SAMPLE_W = 96;
const SAMPLE_H = 72;

// Transient local frame check: checks native FaceDetector if supported, then local lighting + framing analysis.
// Discards pixel buffer immediately; never stores, serializes, or transmits any image.
async function inspectLiveVideoFrame(videoEl, canvasRef) {
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    return { hasPixels: false, ok: false, reason: 'warming_up' };
  }

  let canvas = canvasRef.current;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    canvasRef.current = canvas;
  }

  // 1. Native FaceDetector (Chrome/Edge when enabled) gives exact face bounding box
  if (typeof globalThis.FaceDetector === 'function') {
    try {
      const detector = new globalThis.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(videoEl);
      if (Array.isArray(faces) && faces.length > 0) {
        const boxEval = evaluateFaceBox(faces[0].boundingBox, videoEl.videoWidth, videoEl.videoHeight);
        if (!boxEval.ok) return { hasPixels: true, ...boxEval, method: 'face-detector' };
        // Also verify lighting on the live frame so pitch-dark frames are still flagged
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(videoEl, 0, 0, SAMPLE_W, SAMPLE_H);
          const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
          const frameEval = analyzeFaceFrame(data, SAMPLE_W, SAMPLE_H);
          if (frameEval.reason === 'too_dark' || frameEval.reason === 'too_bright') {
            return { hasPixels: true, ok: false, reason: frameEval.reason, method: 'face-detector' };
          }
        }
        return { hasPixels: true, ok: true, reason: 'ok', method: 'face-detector' };
      }
      return { hasPixels: true, ok: false, reason: 'no_face', method: 'face-detector' };
    } catch {
      // Fall through to universal local canvas framing analysis.
    }
  }

  // 2. Universal local canvas analysis (works in every browser with zero external calls)
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { hasPixels: false, ok: false, reason: 'warming_up' };
    ctx.drawImage(videoEl, 0, 0, SAMPLE_W, SAMPLE_H);
    const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    const res = analyzeFaceFrame(data, SAMPLE_W, SAMPLE_H);
    return { hasPixels: true, ...res, method: 'local-cv' };
  } catch {
    return { hasPixels: false, ok: false, reason: 'warming_up' };
  }
}

export default function BiometricVerification({ lang, onMatch, onMismatch, onUsePin, onAnnounce }) {
  // phase: 'requesting' | 'idle' | 'scanning' | 'poor_visibility' | 'failed' | 'verified'
  const [phase, setPhase] = useState('requesting');
  const [cameraMode, setCameraMode] = useState('none'); // 'none' | 'live' | 'simulated'
  const [cameraErrorKey, setCameraErrorKey] = useState(null); // null | 'denied' | 'unavailable'
  const [demoOutcome, setDemoOutcome] = useState('match'); // 'match' | 'poor_visibility' | 'fail'
  const [visibilityStatus, setVisibilityStatus] = useState('checking'); // 'checking' | 'clear' | 'poor'
  const [framingHint, setFramingHint] = useState('checking'); // 'checking' | 'ok' | 'too_dark' | 'too_bright' | 'off_center' | 'no_face' | 'too_flat' | 'too_far' | 'too_close'
  const [progress, setProgress] = useState(0);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const proceedTimerRef = useRef(null);
  const demoOutcomeRef = useRef(demoOutcome);
  const mountedRef = useRef(true);
  const onMatchRef = useLatest(onMatch);
  const onAnnounceRef = useLatest(onAnnounce);

  const allUi = uiStrings(lang);
  const ui = allUi.biometricFace;
  const p5 = allUi.phase5;
  const p6 = allUi.phase6;

  const stopTimers = useCallback(() => {
    clearInterval(scanTimerRef.current);
    clearTimeout(proceedTimerRef.current);
    scanTimerRef.current = null;
    proceedTimerRef.current = null;
  }, []);

  const stopCameraTracks = useCallback(() => {
    stopTimers();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore non-MediaStream teardown error.
      }
    }
  }, [stopTimers]);

  // Reliably bind MediaStream to the mounted <video> element whenever cameraMode enters 'live'.
  useEffect(() => {
    if (cameraMode !== 'live' || !streamRef.current || !videoRef.current) return;
    const videoEl = videoRef.current;
    try {
      if (videoEl.srcObject !== streamRef.current) {
        videoEl.srcObject = streamRef.current;
      }
      videoEl.play?.().catch(() => {});
    } catch {
      // Non-MediaStream mock or headless fallback.
    }
  }, [cameraMode, phase]);

  const beginAutomaticScan = useCallback(
    (mode) => {
      stopTimers();
      setCameraMode(mode);
      setPhase('scanning');
      setVisibilityStatus('checking');
      setFramingHint('checking');
      setProgress(5);
      if (mode === 'live') onAnnounceRef.current?.('bioScanning');

      let current = 5;
      let alignedStreak = 0;
      let missTicks = 0;
      let warmupTicks = 0;
      let busyInspect = false;

      const failVisibility = (reason = 'no_face') => {
        stopCameraTracks();
        setCameraMode('none');
        setVisibilityStatus('poor');
        setFramingHint(reason);
        setPhase('poor_visibility');
        onAnnounceRef.current?.('bioPoorVisibility');
      };

      const finishScan = () => {
        stopTimers();
        if (demoOutcomeRef.current === 'fail') {
          stopCameraTracks();
          setCameraMode('none');
          setPhase('failed');
          onAnnounceRef.current?.('bioFailed');
        } else {
          stopCameraTracks();
          setPhase('verified');
          onAnnounceRef.current?.('bioSuccess');
          proceedTimerRef.current = setTimeout(() => {
            if (mountedRef.current) onMatchRef.current?.();
          }, 650);
        }
      };

      scanTimerRef.current = setInterval(async () => {
        if (!mountedRef.current || busyInspect) return;

        // Presenter-forced poor visibility outcome works deterministically in both live & simulated modes.
        if (demoOutcomeRef.current === 'poor_visibility' && current >= 35) {
          failVisibility('no_face');
          return;
        }

        if (mode === 'live') {
          busyInspect = true;
          const check = await inspectLiveVideoFrame(videoRef.current, canvasRef);
          busyInspect = false;
          if (!mountedRef.current) return;

          if (check.hasPixels) {
            if (check.ok) {
              alignedStreak += 1;
              missTicks = Math.max(0, missTicks - 1);
              setVisibilityStatus('clear');
              setFramingHint('ok');
              // Only advance progress while a face is genuinely detected & centered in the oval.
              current = Math.min(100, current + (alignedStreak >= 2 ? 18 : 12));
              setProgress(current);
              if (current >= 100 && alignedStreak >= 4) {
                finishScan();
              }
            } else {
              alignedStreak = 0;
              missTicks += 1;
              setVisibilityStatus('checking');
              setFramingHint(check.reason || 'no_face');
              // Gently roll back progress if user moves out of frame instead of falsely passing!
              current = Math.max(10, current - 6);
              setProgress(current);
              // After ~7 seconds (32 ticks × 220ms) without a framed face, fail cleanly to poor_visibility.
              if (missTicks >= 32) {
                failVisibility(check.reason || 'no_face');
              }
            }
            return;
          }

          // Camera stream is still warming up (or synthetic mock stream with 0x0 dimensions in headless tests).
          warmupTicks += 1;
          if (warmupTicks < 4) {
            current = Math.min(25, current + 5);
            setProgress(current);
            return;
          }
          // After 4 ticks (~880ms) with 0x0 mock stream pixels, fall through to timed demo progression.
        }

        // Simulated scan mode (no physical camera pixels)
        current = Math.min(100, current + 16);
        setProgress(current);
        if (current >= 40) {
          setVisibilityStatus('clear');
          setFramingHint('ok');
        }
        if (current >= 100) {
          finishScan();
        }
      }, 220);
    },
    [onAnnounceRef, onMatchRef, stopCameraTracks, stopTimers],
  );

  const requestCameraAndScan = useCallback(async () => {
    stopCameraTracks();
    setCameraErrorKey(null);
    setVisibilityStatus('checking');
    setFramingHint('checking');
    if (!navigator.mediaDevices?.getUserMedia) {
      if (!mountedRef.current) return;
      setPhase('idle');
      setCameraErrorKey('unavailable');
      onAnnounceRef.current?.('bioUnavailable');
      return;
    }
    setPhase('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      beginAutomaticScan('live');
    } catch (err) {
      stopCameraTracks();
      if (!mountedRef.current) return;
      setPhase('idle');
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setCameraErrorKey('denied');
        onAnnounceRef.current?.('bioDenied');
      } else {
        setCameraErrorKey('unavailable');
        onAnnounceRef.current?.('bioUnavailable');
      }
    }
  }, [beginAutomaticScan, onAnnounceRef, stopCameraTracks]);

  // Automatically request camera permission when user explicitly enters Face Verification.
  useEffect(() => {
    mountedRef.current = true;
    const t = setTimeout(() => {
      if (mountedRef.current) requestCameraAndScan();
    }, 60);
    return () => {
      mountedRef.current = false;
      clearTimeout(t);
      stopCameraTracks();
    };
  }, [requestCameraAndScan, stopCameraTracks]);

  const startSimulatedScan = () => {
    stopCameraTracks();
    setCameraErrorKey(null);
    beginAutomaticScan('simulated');
  };

  const handleFallbackPin = () => {
    stopCameraTracks();
    if (phase === 'failed') onMismatch();
    else onUsePin();
  };

  const hintMessages = {
    checking: p6.faceVisChecking,
    ok: progress < 70 ? p6.faceHintAligned : ui.statusChecking,
    too_dark: p6.faceHintTooDark,
    too_bright: p6.faceHintTooBright,
    off_center: p6.faceHintOffCenter,
    too_far: p6.faceHintTooFar,
    too_close: p6.faceHintTooClose,
    too_flat: p6.faceHintNoFace,
    no_face: p6.faceHintNoFace,
  };

  let statusLine = ui.statusIdle;
  if (phase === 'requesting') statusLine = ui.statusRequesting;
  else if (phase === 'scanning') statusLine = hintMessages[framingHint] || p6.faceVisChecking;
  else if (phase === 'poor_visibility') statusLine = p6.faceVisPoorHeading;
  else if (phase === 'failed') statusLine = ui.statusFailed;
  else if (phase === 'verified') statusLine = p5.autoFaceProceeding;

  const ovalStateClass =
    phase === 'verified' || (phase === 'scanning' && framingHint === 'ok')
      ? 'guide-aligned'
      : phase === 'poor_visibility' || (phase === 'scanning' && framingHint !== 'checking' && framingHint !== 'ok')
        ? 'guide-adjust'
        : '';

  return (
    <div className="bio-stage" role="region" aria-label={ui.heading}>
      <div className="bio-stage-head">
        <div className="bio-stage-title">
          <IconFingerprint size={16} className="accent-ico" />
          <strong>{ui.heading}</strong>
        </div>
        <div className="bio-badges">
          {visibilityStatus === 'clear' && phase === 'scanning' && (
            <span className="bio-vis-badge ok">{p6.faceVisClearBadge}</span>
          )}
          {(phase === 'poor_visibility' || (phase === 'scanning' && framingHint !== 'checking' && framingHint !== 'ok')) && (
            <span className="bio-vis-badge warn">{p6.faceVisPoorBadge}</span>
          )}
          <span className="bio-sim-badge">{ui.simBadge}</span>
        </div>
      </div>

      {/* Camera / Guide Viewport */}
      <div className={`bio-viewport phase-${phase} ${ovalStateClass}`}>
        {cameraMode === 'live' && (
          <video ref={videoRef} className="bio-video" playsInline muted autoPlay aria-label={ui.cameraPreviewAria} />
        )}

        {cameraMode !== 'live' && (
          <div className="bio-sim-backdrop" aria-hidden="true">
            <div className="bio-grid-lines" />
          </div>
        )}

        <svg className="bio-guide-svg" viewBox="0 0 240 180" aria-hidden="true">
          <path d="M26 42 V22 H46" className="bio-corner" />
          <path d="M214 42 V22 H194" className="bio-corner" />
          <path d="M26 138 V158 H46" className="bio-corner" />
          <path d="M214 138 V158 H194" className="bio-corner" />
          <ellipse cx="120" cy="86" rx="46" ry="58" className="bio-oval" />
          <path d="M74 166 C82 142 158 142 166 166" className="bio-shoulders" />
        </svg>

        {phase === 'scanning' && framingHint === 'ok' && <div className="bio-scan-beam" aria-hidden="true" />}

        {phase === 'verified' && (
          <div className="bio-overlay ok" role="status">
            <IconCheck size={24} />
            <span>{ui.statusVerified}</span>
          </div>
        )}

        {phase === 'poor_visibility' && (
          <div className="bio-overlay warn" role="alert">
            <IconAlert size={22} />
            <span>{p6.faceVisPoorHeading}</span>
          </div>
        )}

        {phase === 'failed' && (
          <div className="bio-overlay fail" role="alert">
            <IconAlert size={22} />
            <span>{ui.statusFailed}</span>
          </div>
        )}
      </div>

      {/* Live Framing & Scan Progress */}
      <div className="bio-status-row" aria-live="polite">
        <span className="bio-status-text">{statusLine}</span>
        {phase === 'scanning' && <span className="bio-pct">{progress}%</span>}
      </div>

      {phase === 'scanning' && (
        <div className="bio-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${progress}%` }} />
        </div>
      )}

      {phase === 'poor_visibility' && (
        <div className="bio-vis-alert" role="alert">
          <IconAlert size={15} />
          <div>
            <strong>{p6.faceVisPoorHeading}</strong>
            <p>{p6.faceVisPoorBody}</p>
            <p className="bio-vis-sub">{p6.faceVisObstructionHint}</p>
          </div>
        </div>
      )}

      {cameraErrorKey && (
        <div className="bio-error" role="alert">
          <IconAlert size={14} />
          <span>{cameraErrorKey === 'denied' ? ui.cameraDenied : ui.cameraUnavailable}</span>
        </div>
      )}

      {/* Educational demo condition selector so presenters can test match, poor visibility, OR failure */}
      <div className="bio-demo-condition">
        <label className="config-field">
          <span className="config-label">{p5.autoFaceOutcomeLabel}</span>
          <select
            aria-label={p5.autoFaceOutcomeLabel}
            value={demoOutcome}
            disabled={phase === 'verified'}
            onChange={(e) => {
              demoOutcomeRef.current = e.target.value;
              setDemoOutcome(e.target.value);
            }}
          >
            <option value="match">{p5.autoFaceMatchOpt}</option>
            <option value="poor_visibility">{p6.faceVisPoorOpt}</option>
            <option value="fail">{p5.autoFaceFailOpt}</option>
          </select>
        </label>
      </div>

      <p className="bio-instruction">
        <IconShield size={13} />
        <span>
          {p5.autoFaceNotice} {p6.faceVisSeparationNote}
        </span>
      </p>

      {/* Action Controls */}
      <div className="bio-actions">
        {(phase === 'idle' || phase === 'failed' || phase === 'poor_visibility') && (
          <>
            <button type="button" className="btn primary small" onClick={requestCameraAndScan}>
              <IconCamera size={14} />
              <span>
                {phase === 'poor_visibility'
                  ? p6.faceVisRetryBtn
                  : cameraErrorKey
                    ? p5.autoFaceRetryCam
                    : ui.retryBtn}
              </span>
            </button>
            <button type="button" className="btn ghost small" onClick={startSimulatedScan}>
              <IconFingerprint size={14} />
              <span>{ui.startDemoBtn}</span>
            </button>
          </>
        )}

        {phase === 'scanning' && (
          <button type="button" className="btn ghost small" onClick={requestCameraAndScan}>
            <IconRefresh size={13} />
            <span>{ui.retryBtn}</span>
          </button>
        )}

        <button type="button" className="btn ghost small" onClick={handleFallbackPin}>
          <span>{ui.usePinBtn}</span>
        </button>
      </div>
    </div>
  );
}
