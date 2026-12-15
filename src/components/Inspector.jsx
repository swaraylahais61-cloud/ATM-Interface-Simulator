import { uiStrings } from '../core/i18n-ui.js';

export default function Inspector({ trace, lang, onClear }) {
  const ui = uiStrings(lang).inspector;

  return (
    <div className="inspector">
      <div className="panel-head">
        <div>
          <h2>{ui.title}</h2>
          <p className="muted">{ui.subtitle}</p>
        </div>
        {trace.length > 0 && (
          <button className="btn ghost small" onClick={onClear}>
            {ui.clear}
          </button>
        )}
      </div>
      {trace.length === 0 ? (
        <p className="empty">{ui.empty}</p>
      ) : (
        <ol className="trace">
          {trace.map((t) => (
            <li key={t.id} className={`trace-item tone-${t.tone}`}>
              <div className="trace-head">
                <span className="pill">{ui.tones[t.tone] || t.tone}</span>
                <strong>{t.title}</strong>
                <time>{t.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
              </div>
              {t.body && <p>{t.body}</p>}
              {t.code && <pre>{t.code}</pre>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
