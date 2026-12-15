import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getChapters } from './app/chapters.js';
import { useAtm } from './app/useAtm.js';
import { useLatest } from './app/useLatest.js';
import AccessibilityMenu from './components/AccessibilityMenu.jsx';
import AttackLab from './components/AttackLab.jsx';
import Inspector from './components/Inspector.jsx';
import Journal from './components/Journal.jsx';
import MobileBankingModal from './components/MobileBankingModal.jsx';
import Operator from './components/Operator.jsx';
import ReceiptModal from './components/ReceiptModal.jsx';
import Stage from './components/Stage.jsx';
import TopBar from './components/TopBar.jsx';
import Tour, { ChapterList } from './components/Tour.jsx';
import { uiStrings } from './core/i18n-ui.js';
import { S } from './core/machine.js';
import { createBridge } from './scene/bridge.js';
import { createRig } from './scene/rig.js';

const KEYMAP = { Enter: 'enter', Backspace: 'clear', Delete: 'clear', Escape: 'cancel' };
const FKEYS = { F1: 'L2', F2: 'L3', F3: 'L4', F5: 'R2', F6: 'R3', F7: 'R4' };

export default function App() {
  const iframeRef = useRef(null);
  const [scene, setScene] = useState({ status: 'loading', bridge: null, rig: null });
  const [mode, setMode] = useState('tour');
  const [chapter, setChapter] = useState(0);
  const [autoCamera, setAutoCamera] = useState(true);
  const [panel, setPanel] = useState('atm');
  const [a11yOpen, setA11yOpen] = useState(false);

  useEffect(() => {
    const bridge = createBridge(iframeRef.current);
    const rig = createRig(bridge);
    let done = false;
    const failTimer = setTimeout(() => !done && setScene((s) => ({ ...s, status: 'error' })), 30000);
    rig
      .init()
      .then(() => {
        done = true;
        setScene({ status: 'ready', bridge, rig });
      })
      .catch(() => setScene((s) => ({ ...s, status: 'error' })));
    setScene({ status: 'loading', bridge, rig });
    return () => {
      clearTimeout(failTimer);
      bridge.destroy();
    };
  }, []);

  const ready = scene.status === 'ready';
  const atm = useAtm({
    rig: ready ? scene.rig : null,
    active: mode !== 'tour',
    autoCamera,
    homeShot: mode === 'attack' ? 'attack' : 'operate',
  });

  const lang = atm.state.lang;
  const currency = atm.state.currency;
  const ui = useMemo(() => uiStrings(lang), [lang]);
  const chapters = useMemo(() => getChapters(lang, currency), [lang, currency]);
  const modalOpen = Boolean(atm.activeReceipt || atm.mobileOpen || a11yOpen);

  const handleKey = useCallback(
    (key) => {
      if (modalOpen) return;
      if (mode === 'tour') {
        if (key === 'ArrowRight') setChapter((c) => Math.min(c + 1, chapters.length - 1));
        if (key === 'ArrowLeft') setChapter((c) => Math.max(c - 1, 0));
        return;
      }
      if (/^\d$/.test(key)) atm.pressKey(key);
      else if (KEYMAP[key]) atm.pressKey(KEYMAP[key]);
      else if (FKEYS[key]) atm.pressSlot(FKEYS[key]);
    },
    [mode, modalOpen, atm, chapters.length],
  );

  // Keyboard input from the page, and from the scene when the iframe has focus.
  const keyRef = useLatest(handleKey);
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key in FKEYS || e.key === 'Backspace') e.preventDefault();
      keyRef.current(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyRef]);

  // Clicking the 3D scene moves keyboard focus into the iframe, where key presses can't reach
  // the app. Hand focus back once the click has finished so typing on the keyboard keeps working.
  useEffect(() => {
    if (mode === 'tour') return;
    const onBlur = () =>
      setTimeout(() => {
        if (document.activeElement === iframeRef.current) {
          iframeRef.current.blur();
          window.focus();
        }
      }, 400);
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [mode]);

  const clickRef = useLatest((name) => mode !== 'tour' && atm.handleSceneClick(name));
  useEffect(() => {
    if (!scene.bridge) return;
    const offEvent = scene.bridge.on('event', (m) => m.event === 'mouseDown' && clickRef.current(m.target?.name));
    const offKey = scene.bridge.on('key', (k) => keyRef.current(k));
    return () => {
      offEvent();
      offKey();
    };
  }, [scene.bridge, clickRef, keyRef]);

  const switchMode = (next) => {
    setMode(next);
    setPanel(next === 'attack' ? 'attack' : 'atm');
  };

  const a11yActive = Boolean(
    atm.prefs.accessibleMode ||
      atm.prefs.highContrast ||
      atm.prefs.largeText ||
      atm.prefs.reducedMotion ||
      atm.prefs.keyboardMode ||
      atm.prefs.privacyMode ||
      atm.prefs.voiceEnabled,
  );
  const appClasses = [
    'app',
    atm.prefs.accessibleMode ? 'a11y-mode' : '',
    atm.prefs.highContrast ? 'high-contrast' : '',
    atm.prefs.largeText ? 'large-text' : '',
    atm.prefs.reducedMotion ? 'reduced-motion' : '',
    atm.prefs.keyboardMode ? 'keyboard-mode' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={appClasses}>
      <a
        href="#atm-terminal"
        className="skip-link no-print"
        onClick={() => {
          if (mode === 'tour') switchMode('use');
        }}
      >
        {ui.phase5.skipToAtm}
      </a>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {atm.srAnnouncement}
      </div>
      <TopBar
        mode={mode}
        onMode={switchMode}
        lang={lang}
        onLang={atm.setLanguage}
        currency={currency}
        onCurrency={atm.setCurrency}
        currencyLocked={atm.currencyLocked}
        a11yActive={a11yActive}
        onOpenA11y={() => setA11yOpen(true)}
      />
      <main className="layout no-print">
        <Stage
          iframeRef={iframeRef}
          status={scene.status}
          mode={mode}
          lang={lang}
          autoCamera={autoCamera}
          onAutoCamera={setAutoCamera}
        >
          {mode === 'tour' && (
            <Tour
              chapters={chapters}
              lang={lang}
              index={chapter}
              onIndex={setChapter}
              rig={ready ? scene.rig : null}
              onFinish={(target) => switchMode(target)}
            />
          )}
        </Stage>

        <aside className="sidebar" aria-label={ui.tabs.controlPanelAria}>
          {mode === 'tour' ? (
            <ChapterList chapters={chapters} lang={lang} index={chapter} onIndex={setChapter} onSkip={() => switchMode('use')} />
          ) : (
            <>
              <div className="tabs" role="tablist">
                {(mode === 'attack' ? ['attack', 'atm', 'security', 'journal'] : ['atm', 'security', 'journal']).map((id) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={panel === id}
                    className={panel === id ? 'tab active' : 'tab'}
                    onClick={() => setPanel(id)}
                  >
                    {ui.tabs[id]}
                    {id === 'security' && atm.trace.length > 0 && <span className="badge">{atm.trace.length}</span>}
                  </button>
                ))}
              </div>
              <div className="panel-body" role="tabpanel">
                {panel === 'atm' && <Operator atm={atm} onOpenA11y={() => setA11yOpen(true)} />}
                {panel === 'attack' && <AttackLab atm={atm} />}
                {panel === 'security' && <Inspector trace={atm.trace} lang={lang} onClear={atm.clearTrace} />}
                {panel === 'journal' && <Journal atm={atm} />}
              </div>
            </>
          )}
        </aside>
      </main>

      <ReceiptModal receipt={atm.activeReceipt} lang={lang} onClose={atm.closeReceipt} />

      <MobileBankingModal
        open={atm.mobileOpen}
        lang={lang}
        activeChallenge={atm.state.screen === S.CARDLESS_QR ? atm.state.data : null}
        lastCardlessResult={atm.lastCardlessResult}
        onInspect={atm.inspectCardlessToken}
        onApprove={atm.approveCardlessToken}
        onDecline={atm.declineCardlessToken}
        onAnnounce={atm.announceEvent}
        onClose={() => atm.setMobileOpen(false)}
      />

      <AccessibilityMenu
        open={a11yOpen}
        lang={lang}
        onSetLanguage={atm.setLanguage}
        prefs={atm.prefs}
        speechState={atm.speechState}
        voiceInfo={atm.voiceInfo}
        onUpdatePrefs={atm.updatePrefs}
        onRepeatPrompt={atm.speakCurrentPrompt}
        onPauseVoice={atm.pauseVoice}
        onResumeVoice={atm.resumeVoice}
        onStopVoice={atm.stopVoice}
        onResetDemoData={atm.resetDemoData}
        onClose={() => setA11yOpen(false)}
      />
    </div>
  );
}
