import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../app/useLatest.js';
import { LANGUAGES } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { isSpeechSupported, speakText } from '../core/voice.js';
import { SPEECH_ACCENT_OPTIONS } from '../core/voice-commands.js';
import { IconPause, IconPlay, IconRefresh, IconStop, IconVolume } from './Icons.jsx';

export default function AccessibilityMenu({
  open,
  lang,
  onSetLanguage,
  prefs,
  speechState,
  voiceInfo,
  onUpdatePrefs,
  onRepeatPrompt,
  onPauseVoice,
  onResumeVoice,
  onStopVoice,
  onResetDemoData,
  onClose,
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const dialogRef = useRef(null);
  const prevFocusRef = useRef(null);
  const onCloseRef = useLatest(onClose);

  const handleClose = useCallback(() => {
    setConfirmReset(false);
    onCloseRef.current?.();
    if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
      prevFocusRef.current.focus();
    }
  }, [onCloseRef]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement;
    requestAnimationFrame(() => dialogRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  if (!open) return null;

  const allUi = uiStrings(lang);
  const ui = allUi.a11y;
  const termUi = allUi.terminal;
  const vb = allUi.voiceBar;
  const p5 = allUi.phase5;
  const p6 = allUi.phase6;
  const speechOk = isSpeechSupported();

  const voiceAvailabilityLine = voiceInfo?.voiceName
    ? voiceInfo.fallbackUsed
      ? p6.voiceFallbackWarning(voiceInfo.targetLocale, voiceInfo.voiceName)
      : vb.voiceActiveInfo(voiceInfo.voiceName, voiceInfo.voiceLang || voiceInfo.targetLocale)
    : vb.voiceNoListInfo(voiceInfo?.targetLocale || 'en-US');

  return (
    <div className="modal-backdrop" role="presentation" onClick={handleClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-card a11y-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="a11y-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="a11y-dialog-title">{ui.panelTitle}</h2>
            <p className="muted">{ui.panelSubtitle}</p>
          </div>
          <button className="btn ghost small" onClick={handleClose}>
            {ui.closeBtn}
          </button>
        </div>

        <div className="a11y-section">
          <label className="setting-toggle">
            <div>
              <strong>{ui.accessibleMode}</strong>
              <span>{ui.accessibleModeDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.accessibleMode}
              onChange={(e) => onUpdatePrefs({ accessibleMode: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{ui.highContrast}</strong>
              <span>{ui.highContrastDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.highContrast}
              onChange={(e) => onUpdatePrefs({ highContrast: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{ui.largeText}</strong>
              <span>{ui.largeTextDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.largeText}
              onChange={(e) => onUpdatePrefs({ largeText: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{p5.reducedMotion}</strong>
              <span>{p5.reducedMotionDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.reducedMotion}
              onChange={(e) => onUpdatePrefs({ reducedMotion: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{p5.keyboardMode}</strong>
              <span>{p5.keyboardModeDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.keyboardMode}
              onChange={(e) => onUpdatePrefs({ keyboardMode: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{p6.captionsToggle}</strong>
              <span>{p6.captionsToggleDesc}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.visualCaptions}
              onChange={(e) => onUpdatePrefs({ visualCaptions: e.target.checked })}
            />
          </label>

          <label className="setting-toggle">
            <div>
              <strong>{termUi.privacyOff}</strong>
              <span>{termUi.privacyActiveBanner}</span>
            </div>
            <input
              type="checkbox"
              checked={prefs.privacyMode}
              onChange={(e) => onUpdatePrefs({ privacyMode: e.target.checked })}
            />
          </label>
        </div>

        <div className="a11y-section">
          <h3>{ui.voiceTitle}</h3>
          {!speechOk ? (
            <p className="muted">{ui.voiceUnsupported}</p>
          ) : (
            <>
              <label className="setting-toggle">
                <div>
                  <strong>{ui.voiceEnabled}</strong>
                  <span>{ui.voiceEnabledDesc}</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.voiceEnabled}
                  onChange={(e) => onUpdatePrefs({ voiceEnabled: e.target.checked })}
                />
              </label>

              <div className="voice-grid">
                {onSetLanguage && (
                  <label className="config-field">
                    <span className="config-label">{p6.appLangLabel}</span>
                    <select
                      aria-label={p6.appLangLabel}
                      value={lang}
                      onChange={(e) => {
                        onSetLanguage(e.target.value);
                        onUpdatePrefs({ voiceLang: 'auto' });
                      }}
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label} ({l.short})
                        </option>
                      ))}
                    </select>
                    <span className="field-hint">{p6.appLangDesc}</span>
                  </label>
                )}

                <label className="config-field">
                  <span className="config-label">{ui.voiceLangLabel}</span>
                  <select
                    aria-label={ui.voiceLangLabel}
                    value={prefs.voiceLang}
                    onChange={(e) => onUpdatePrefs({ voiceLang: e.target.value })}
                  >
                    <option value="auto">{ui.voiceLangAuto}</option>
                    <option value="en">{ui.voiceLangEn}</option>
                    <option value="id">{ui.voiceLangId}</option>
                    <option value="fr">{vb.voiceLangFr}</option>
                    <option value="es">{vb.voiceLangEs}</option>
                  </select>
                </label>

                <label className="config-field">
                  <span className="config-label">{p6.speechAccentLabel}</span>
                  <select
                    aria-label={p6.speechAccentLabel}
                    value={prefs.speechAccent || 'auto'}
                    onChange={(e) => onUpdatePrefs({ speechAccent: e.target.value })}
                  >
                    {SPEECH_ACCENT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">{p6.speechAccentDesc}</span>
                </label>

                <label className="config-field">
                  <span className="config-label">
                    {ui.voiceRateLabel}: {prefs.voiceRate.toFixed(1)}×
                  </span>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.1"
                    value={prefs.voiceRate}
                    onChange={(e) => onUpdatePrefs({ voiceRate: Number(e.target.value) })}
                  />
                </label>

                <label className="config-field">
                  <span className="config-label">
                    {ui.voiceVolumeLabel}: {Math.round(prefs.voiceVolume * 100)}%
                  </span>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.1"
                    value={prefs.voiceVolume}
                    onChange={(e) => onUpdatePrefs({ voiceVolume: Number(e.target.value) })}
                  />
                </label>
              </div>

              <p className={voiceInfo?.fallbackUsed ? 'voice-availability-note voice-fallback-warn' : 'voice-availability-note'}>
                {voiceAvailabilityLine}
              </p>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn primary small"
                  onClick={() =>
                    speakText(ui.voiceTestPhrase, {
                      enabled: true,
                      appLang: lang,
                      voiceLang: prefs.voiceLang,
                      rate: prefs.voiceRate,
                      volume: prefs.voiceVolume,
                    })
                  }
                >
                  <IconVolume size={13} />
                  <span>{ui.voiceTestBtn}</span>
                </button>
                <button type="button" className="btn ghost small" onClick={onRepeatPrompt}>
                  <IconRefresh size={13} />
                  <span>{ui.voiceRepeatBtn}</span>
                </button>
                {speechState === 'paused' ? (
                  <button type="button" className="btn ghost small" onClick={onResumeVoice}>
                    <IconPlay size={13} />
                    <span>{vb.resumeBtn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={speechState !== 'speaking'}
                    onClick={onPauseVoice}
                  >
                    <IconPause size={13} />
                    <span>{vb.pauseBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={speechState !== 'speaking' && speechState !== 'paused'}
                  onClick={onStopVoice}
                >
                  <IconStop size={13} />
                  <span>{vb.stopBtn}</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="a11y-section">
          <h3>{ui.persistenceTitle}</h3>
          <p className="muted">{ui.persistenceDesc}</p>
          {confirmReset ? (
            <div className="reset-confirm" role="alertdialog" aria-labelledby="reset-confirm-title">
              <strong id="reset-confirm-title">{ui.resetConfirmTitle}</strong>
              <p>{ui.resetConfirmBody}</p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn danger small"
                  onClick={async () => {
                    await onResetDemoData();
                    setConfirmReset(false);
                  }}
                >
                  {ui.resetConfirmYes}
                </button>
                <button type="button" className="btn ghost small" onClick={() => setConfirmReset(false)}>
                  {ui.resetConfirmNo}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn danger small" onClick={() => setConfirmReset(true)}>
              {ui.resetBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
