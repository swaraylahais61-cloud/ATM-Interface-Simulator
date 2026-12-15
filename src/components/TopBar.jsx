import { CURRENCY_LIST } from '../core/currencies.js';
import { LANGUAGES } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { IconAccessibility, IconGlobe } from './Icons.jsx';

const MODE_IDS = ['tour', 'use', 'attack'];

export default function TopBar({
  mode,
  onMode,
  lang,
  onLang,
  currency,
  onCurrency,
  currencyLocked,
  a11yActive,
  onOpenA11y,
}) {
  const ui = uiStrings(lang).topBar;
  const a11yUi = uiStrings(lang).a11y;
  const lockedTitle = uiStrings(lang).operator.currencySelector.lockedHint;

  return (
    <header className="topbar no-print">
      <div className="brand">
        <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 21 7v10l-9 5-9-5V7z" />
        </svg>
        <span className="brand-name">{ui.brandName}</span>
        <span className="brand-tag">v2</span>
      </div>

      <nav className="modes" aria-label={ui.modesAria}>
        {MODE_IDS.map((id) => (
          <button
            key={id}
            className={mode === id ? 'mode active' : 'mode'}
            aria-pressed={mode === id}
            onClick={() => onMode(id)}
          >
            {ui.modes[id]}
          </button>
        ))}
      </nav>

      <div className="topbar-controls">
        <label className="pill-select" title={ui.languageAria}>
          <IconGlobe size={13} className="pill-ico" />
          <span className="sr-only">{ui.languageAria}</span>
          <select aria-label={ui.languageAria} value={lang} onChange={(e) => onLang(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <label className="pill-select" title={currencyLocked ? lockedTitle : ui.currencyAria}>
          <span className="sr-only">{ui.currencyAria}</span>
          <select
            aria-label={ui.currencyAria}
            value={currency}
            disabled={currencyLocked}
            onChange={(e) => onCurrency(e.target.value)}
          >
            {CURRENCY_LIST.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={a11yActive ? 'pill-btn active' : 'pill-btn'}
          aria-pressed={a11yActive}
          title={a11yUi.buttonTitle}
          onClick={onOpenA11y}
        >
          <IconAccessibility size={13} />
          <span>{a11yUi.buttonLabel}</span>
        </button>

        <div className="test-card" title={ui.testCardTitle}>
          {ui.testPin} <kbd>4826</kbd>
        </div>
      </div>
    </header>
  );
}
