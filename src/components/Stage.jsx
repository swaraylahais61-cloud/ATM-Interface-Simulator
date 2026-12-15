import { uiStrings } from '../core/i18n-ui.js';
import { SCENE_URL } from '../scene/bridge.js';

export default function Stage({ iframeRef, status, mode, lang, autoCamera, onAutoCamera, children }) {
  const ui = uiStrings(lang).stage;

  return (
    <section className="stage" aria-label={ui.ariaLabel}>
      <iframe
        ref={iframeRef}
        className="scene"
        src={SCENE_URL}
        title={ui.iframeTitle}
        allow="autoplay; fullscreen"
      />
      {status !== 'ready' && (
        <div className="stage-veil" role="status">
          {status === 'error' ? (
            <>
              <strong>{ui.loadErrorTitle}</strong>
              <span>{ui.loadErrorBody}</span>
            </>
          ) : (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>{ui.loading}</span>
            </>
          )}
        </div>
      )}
      {mode !== 'tour' && status === 'ready' && (
        <div className="stage-tools">
          <label className="toggle">
            <input type="checkbox" checked={autoCamera} onChange={(e) => onAutoCamera(e.target.checked)} />
            <span>{ui.followAction}</span>
          </label>
          <span className="stage-hint">{ui.stageHint}</span>
        </div>
      )}
      {children}
    </section>
  );
}
