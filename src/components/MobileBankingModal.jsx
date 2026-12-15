import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../app/useLatest.js';
import { strings } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { formatMoney } from '../core/money.js';
import { IconAlert, IconCamera, IconCheck, IconRefresh } from './Icons.jsx';

export default function MobileBankingModal({
  open,
  lang,
  activeChallenge,
  lastCardlessResult,
  onInspect,
  onApprove,
  onDecline,
  onAnnounce,
  onClose,
}) {
  const [codeInput, setCodeInput] = useState('');
  const [review, setReview] = useState(null);
  const [wantReceipt, setWantReceipt] = useState(true);
  const [errorKey, setErrorKey] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [scanSuccessMsg, setScanSuccessMsg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [approving, setApproving] = useState(false);

  const dialogRef = useRef(null);
  const prevFocusRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const scanLockRef = useRef(false);
  const onCloseRef = useLatest(onClose);

  const allUi = uiStrings(lang);
  const ui = allUi.cardless;
  const p5 = allUi.phase5;
  const t = strings(lang);

  const teardownCamera = useCallback(() => {
    clearInterval(scanTimerRef.current);
    scanTimerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore teardown mismatch.
      }
    }
  }, []);

  const stopCamera = useCallback(() => {
    teardownCamera();
    setCameraOn(false);
  }, [teardownCamera]);

  const handleClose = useCallback(() => {
    stopCamera();
    setReview(null);
    setErrorKey(null);
    setScanSuccessMsg(false);
    setApproving(false);
    scanLockRef.current = false;
    onCloseRef.current?.();
    if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
      prevFocusRef.current.focus();
    }
  }, [onCloseRef, stopCamera]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement;
    requestAnimationFrame(() => dialogRef.current?.focus());
    const tick = setInterval(() => setNowMs(Date.now()), 500);
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(tick);
      window.removeEventListener('keydown', onKey);
      teardownCamera();
    };
  }, [open, handleClose, teardownCamera]);

  const handleLookup = useCallback(
    (raw, { fromCamera = false } = {}) => {
      setErrorKey(null);
      setScanSuccessMsg(false);
      const res = onInspect(raw);
      if (res.ok) {
        setReview(res.challenge);
        stopCamera();
        if (fromCamera) {
          setScanSuccessMsg(true);
          onAnnounce?.('qrScanned');
        }
      } else {
        setReview(null);
        const reason = res.reason || 'TOKEN_NOT_FOUND';
        setErrorKey(reason);
        if (fromCamera) stopCamera();
        onAnnounce?.(reason === 'TOKEN_EXPIRED' ? 'qrExpired' : 'qrInvalid');
      }
    },
    [onAnnounce, onInspect, stopCamera],
  );

  const startCamera = async () => {
    setCameraError(null);
    setErrorKey(null);
    setScanSuccessMsg(false);
    scanLockRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof window.BarcodeDetector !== 'function') {
      setCameraError(ui.cameraUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          try {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.play?.().catch(() => {});
          } catch {
            // Ignore mock stream assignment error.
          }
        }
      });
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      scanTimerRef.current = setInterval(async () => {
        if (scanLockRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes?.length && codes[0].rawValue && !scanLockRef.current) {
            // Atomic lock prevents duplicate scan detections across rapid frames.
            scanLockRef.current = true;
            const detected = codes[0].rawValue;
            setCodeInput(detected);
            handleLookup(detected, { fromCamera: true });
          }
        } catch {
          // Ignore single-frame detection errors.
        }
      }, 300);
    } catch (err) {
      const name = err?.name || '';
      setCameraError(name === 'NotAllowedError' || name === 'PermissionDeniedError' ? ui.cameraDenied : ui.cameraUnsupported);
      stopCamera();
    }
  };

  const handleApprove = async () => {
    if (!review || approving) return;
    setApproving(true);
    setErrorKey(null);
    const res = await onApprove(review.tokenId, { receipt: wantReceipt });
    setApproving(false);
    if (!res.ok) {
      const reason = res.reason || 'TOKEN_EXPIRED';
      setErrorKey(reason);
      setReview(null);
      onAnnounce?.(reason === 'TOKEN_EXPIRED' ? 'qrExpired' : 'qrInvalid');
    }
  };

  if (!open) return null;

  const isCompleted = lastCardlessResult?.status === 'COMPLETED';
  const isApproved = lastCardlessResult?.status === 'APPROVED';
  const remainingSec = review ? Math.max(0, Math.ceil((review.expiresAt - nowMs) / 1000)) : 0;
  const reviewExpired = Boolean(review && remainingSec <= 0);

  return (
    <div className="modal-backdrop" role="presentation" onClick={handleClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-card mobile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-banking-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="mobile-banking-title">{ui.mobileTitle}</h2>
            <p className="muted">{ui.mobileSubtitle}</p>
          </div>
          <button className="btn ghost small" onClick={handleClose}>
            {ui.closeBtn}
          </button>
        </div>

        {isCompleted || isApproved ? (
          <div className="mobile-status ok" role="status">
            <strong>{isCompleted ? ui.completedTitle : ui.approvedTitle}</strong>
            <p>{isCompleted ? ui.completedBody : ui.approvedBody}</p>
            <div className="mobile-amount">
              {formatMoney(lastCardlessResult.amountMinor, lastCardlessResult.currency)}
            </div>
            <button className="btn primary block" onClick={handleClose}>
              {ui.closeBtn}
            </button>
          </div>
        ) : review ? (
          <div className="mobile-review">
            {scanSuccessMsg && (
              <div className="qr-detected-pill" role="status">
                <IconCheck size={14} />
                <span>{p5.qrDetected}</span>
              </div>
            )}
            <h3>{ui.reviewTitle}</h3>
            <dl className="facts">
              <div>
                <dt>{ui.reviewAmount}</dt>
                <dd>{formatMoney(review.amountCents, review.currency)}</dd>
              </div>
              <div>
                <dt>{ui.reviewAccount}</dt>
                <dd>
                  {t[review.account] || review.account} ({review.currency})
                </dd>
              </div>
              <div>
                <dt>{ui.reviewTerminal}</dt>
                <dd>SATM-001</dd>
              </div>
              <div>
                <dt>{ui.reviewExpiry}</dt>
                <dd>{remainingSec > 0 ? ui.expiresIn(remainingSec) : ui.expiredLabel}</dd>
              </div>
            </dl>

            {reviewExpired && (
              <p className="verdict bad" role="alert">
                {ui.errors.TOKEN_EXPIRED}
              </p>
            )}

            <label className="checkbox-row">
              <input type="checkbox" checked={wantReceipt} onChange={(e) => setWantReceipt(e.target.checked)} />
              <span>{ui.receiptCheckbox}</span>
            </label>

            <div className="modal-actions">
              <button className="btn primary" disabled={reviewExpired || approving} onClick={handleApprove}>
                {ui.approveBtn}
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  setReview(null);
                  onDecline(review.tokenId);
                }}
              >
                {ui.declineBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="mobile-entry">
            <div className="camera-box">
              {cameraOn ? (
                <>
                  <div className="qr-scan-viewport">
                    <video ref={videoRef} className="camera-video" playsInline muted autoPlay />
                    <div className="qr-reticle" aria-hidden="true">
                      <span className="qr-scan-line" />
                    </div>
                  </div>
                  <p className="qr-auto-note" role="status">
                    {p5.qrAutoScanning}
                  </p>
                  <button className="btn ghost small" onClick={stopCamera}>
                    {ui.stopCameraBtn}
                  </button>
                </>
              ) : (
                <button className="btn primary block" onClick={startCamera}>
                  <IconCamera size={14} />
                  <span>{errorKey ? p5.qrRetryScan : ui.scanCameraBtn}</span>
                </button>
              )}
              <p className="muted">{cameraError || ui.cameraHint}</p>
            </div>

            <form
              className="manual-token-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleLookup(codeInput);
              }}
            >
              <label className="config-field">
                <span className="config-label">{ui.manualLabel}</span>
                <input
                  type="text"
                  className="text-input"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder={ui.manualPlaceholder}
                  autoComplete="off"
                />
              </label>
              <div className="modal-actions">
                <button type="submit" className="btn primary" disabled={!codeInput.trim()}>
                  {ui.lookupBtn}
                </button>
                {activeChallenge?.tokenId && (
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setCodeInput(activeChallenge.tokenId);
                      handleLookup(activeChallenge.tokenId);
                    }}
                  >
                    {ui.useVisibleTokenBtn}
                  </button>
                )}
              </div>
            </form>

            {errorKey && (
              <div className="verdict bad" role="alert">
                <IconAlert size={14} />
                <span>{ui.errors[errorKey] || errorKey}</span>
                <button
                  type="button"
                  className="hw-micro-link"
                  onClick={() => {
                    setErrorKey(null);
                    setCodeInput('');
                  }}
                >
                  <IconRefresh size={12} /> {p5.qrRetryScan}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
