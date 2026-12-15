import { Fragment, useEffect, useMemo, useState } from 'react';
import { CARD_PROFILES, cardSupportsMethod, maskPan } from '../core/cards.js';
import { CURRENCY_LIST, getCurrency, toMinorUnits } from '../core/currencies.js';
import { LANGUAGES, strings, translateTxDesc } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { S, stageForScreen } from '../core/machine.js';
import { formatDenomination, formatMoney, formatWhole } from '../core/money.js';
import { encodeQrMatrix, qrSvgPaths } from '../core/qr.js';
import { SLOTS } from '../core/screens.js';
import BiometricVerification from './BiometricVerification.jsx';
import CashDispenser from './CashDispenser.jsx';
import {
  IconAccessibility,
  IconAlert,
  IconCard,
  IconCheck,
  IconClock,
  IconContactless,
  IconEye,
  IconEyeOff,
  IconFingerprint,
  IconMic,
  IconMicOff,
  IconPause,
  IconPlay,
  IconPrinter,
  IconQr,
  IconRefresh,
  IconShield,
  IconStop,
  IconVolume,
  IconVolumeOff,
  IconWifi,
  IconWifiOff,
  IconZap,
} from './Icons.jsx';
import { isVoiceCommandsBlockedOnScreen } from '../core/voice-commands.js';

const KEYS = [
  ['1', '2', '3', 'cancel'],
  ['4', '5', '6', 'clear'],
  ['7', '8', '9', 'enter'],
  [null, '0', null, null],
];

const LOCALE_MAP = { en: 'en-US', fr: 'fr-FR', es: 'es-ES', id: 'id-ID' };

function formatLiveClock(date, lang) {
  const locale = LOCALE_MAP[lang] || 'en-US';
  const datePart = date.toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const timePart = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return { datePart, timePart };
}

function TransactionStepper({ screen, stages }) {
  const activeStage = stageForScreen(screen);
  if (activeStage < 0) return null;
  return (
    <ol className="atm-stepper" aria-label="Transaction progress">
      {stages.map((label, idx) => {
        const cls = idx < activeStage ? 'step done' : idx === activeStage ? 'step active' : 'step';
        return (
          <li key={label} className={cls} aria-current={idx === activeStage ? 'step' : undefined}>
            <span className="step-dot">{idx < activeStage ? <IconCheck size={10} /> : idx + 1}</span>
            <span className="step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ATM-integrated Audio Guidance & Optional Voice Command bar.
function VoiceGuidanceBar({ atm, lang }) {
  if (!atm.prefs.voiceEnabled) return null;
  const allUi = uiStrings(lang);
  const vb = allUi.voiceBar;
  const p5 = allUi.phase5;
  const p6 = allUi.phase6;
  const isSpeaking = atm.speechState === 'speaking';
  const isPaused = atm.speechState === 'paused';
  const isBlocked = atm.speechState === 'blocked';
  const isListening = atm.voiceCmdState === 'listening';
  const pinLocked = isVoiceCommandsBlockedOnScreen(atm.state.screen);
  const sessionLocked =
    atm.state.screen === S.RETAINED || atm.state.screen === S.CARD_BLOCKED || Boolean(atm.accountSnapshot?.blocked);
  const cmdAllowed = atm.voiceCmdAllowed;
  const cmdDisabledReason = sessionLocked
    ? p6.voiceCmdLockedOut
    : pinLocked
      ? p5.voiceCmdPinBlocked
      : !cmdAllowed
        ? p6.voiceCmdAuthRequired
        : '';

  let statusLabel = vb.statusReady;
  if (isListening) statusLabel = p5.voiceCmdListening;
  else if (isSpeaking) statusLabel = vb.statusSpeaking;
  else if (isPaused) statusLabel = vb.statusPaused;
  else if (isBlocked) statusLabel = vb.statusBlocked;

  let voiceDetail = vb.voiceNoListInfo(atm.voiceInfo.targetLocale);
  if (atm.voiceInfo.voiceName) {
    voiceDetail = atm.voiceInfo.fallbackUsed
      ? p6.voiceFallbackWarning(atm.voiceInfo.targetLocale, atm.voiceInfo.voiceName)
      : vb.voiceActiveInfo(atm.voiceInfo.voiceName, atm.voiceInfo.voiceLang || atm.voiceInfo.targetLocale);
  }

  return (
    <div className={`voice-bar state-${isListening ? 'listening' : atm.speechState}`} role="region" aria-label={vb.title}>
      <div className="voice-bar-top">
        <div className="voice-bar-id">
          <IconVolume size={14} className="accent-ico" />
          <strong>{vb.title}</strong>
          <span className={isListening ? 'voice-pill listening' : 'voice-pill'}>{statusLabel}</span>
        </div>
        <div className="voice-bar-controls">
          <button type="button" className="bezel-btn" onClick={atm.speakCurrentPrompt} title={vb.repeatBtn}>
            <IconRefresh size={12} />
            <span>{vb.repeatBtn}</span>
          </button>
          {isPaused ? (
            <button type="button" className="bezel-btn active" onClick={atm.resumeVoice} title={vb.resumeBtn}>
              <IconPlay size={12} />
              <span>{vb.resumeBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              className="bezel-btn"
              disabled={!isSpeaking}
              onClick={atm.pauseVoice}
              title={vb.pauseBtn}
            >
              <IconPause size={12} />
              <span>{vb.pauseBtn}</span>
            </button>
          )}
          <button
            type="button"
            className="bezel-btn"
            disabled={!isSpeaking && !isPaused}
            onClick={atm.stopVoice}
            title={vb.stopBtn}
            aria-label={vb.stopBtn}
          >
            <IconStop size={12} />
          </button>
          {atm.voiceCmdSupported && (
            <button
              type="button"
              className={isListening ? 'bezel-btn mic-active' : 'bezel-btn'}
              disabled={!cmdAllowed}
              title={!cmdAllowed ? cmdDisabledReason : isListening ? p5.voiceCmdStopBtn : p5.voiceCmdBtn}
              aria-pressed={isListening}
              onClick={atm.toggleVoiceCommand}
            >
              {isListening ? <IconMicOff size={12} /> : <IconMic size={12} />}
              <span>{isListening ? p5.voiceCmdStopBtn : p5.voiceCmdBtn}</span>
            </button>
          )}
          <button
            type="button"
            className="bezel-btn"
            onClick={() => atm.updatePrefs({ voiceEnabled: false })}
            title={vb.muteBtn}
            aria-label={vb.muteBtn}
          >
            <IconVolumeOff size={12} />
          </button>
        </div>
      </div>
      <div className={atm.voiceInfo.fallbackUsed ? 'voice-bar-meta voice-fallback-warn' : 'voice-bar-meta'}>
        {voiceDetail}
        {cmdDisabledReason && atm.voiceCmdSupported && ` · ${cmdDisabledReason}`}
        {cmdAllowed && isListening && atm.interimVoiceTranscript && ` · ${p6.voiceCmdHearing(atm.interimVoiceTranscript)}`}
        {cmdAllowed && !isListening && atm.lastVoiceTranscript && ` · ${p5.voiceCmdHeard(atm.lastVoiceTranscript)}`}
      </div>
    </div>
  );
}

// Persistent ATM LCD display + aligned lit side keys (FDKs).
function Mirror({
  model,
  state,
  lang,
  now,
  privacyMode,
  voiceEnabled,
  revealBalance,
  onSlot,
  onLang,
  onToggleVoiceGuided,
  onOpenA11y,
  onStartCardless,
  termUi,
  ui,
  cardlessUi,
  p5Ui,
}) {
  const slot = (id) => model.options.find((o) => o.slot === id);
  const sideKey = (id, row) => {
    const o = slot(id);
    return (
      <button
        className={o ? 'fdk on' : 'fdk'}
        style={{ gridRow: row, gridColumn: id[0] === 'L' ? 1 : 3 }}
        onClick={() => o && onSlot(id)}
        disabled={!o}
        aria-label={o ? ui.sideKeyAria(o.label) : ui.unusedSideKeyAria}
        tabIndex={o ? 0 : -1}
      />
    );
  };
  const option = (id) => {
    const o = slot(id);
    if (!o) return <span />;
    const num = <kbd className="opt-num">{SLOTS.indexOf(id) + 1}</kbd>;
    return (
      <button className={id[0] === 'L' ? 'opt left' : 'opt right'} onClick={() => onSlot(id)}>
        {id[0] === 'L' ? (
          <>
            {num}
            <span>{o.label}</span>
          </>
        ) : (
          <>
            <span>{o.label}</span>
            {num}
          </>
        )}
      </button>
    );
  };

  const isIdle = state.screen === S.IDLE;
  const maskBalanceLines = state.screen === S.BALANCE && privacyMode && !revealBalance;
  const clock = formatLiveClock(now, lang);

  return (
    <div className={`mirror tone-${model.tone}`}>
      <div className="lcd-bg" aria-hidden="true" />
      <div className="lcd-head" aria-live="polite">
        <div className="lcd-title">{model.title}</div>
        {isIdle ? (
          <div className="lcd-welcome">
            <div className="lcd-clock">
              <IconClock size={12} />
              <span>{clock.datePart}</span>
              <strong>{clock.timePart}</strong>
            </div>
            <p className="lcd-welcome-sub">{termUi.idleSubtitle}</p>
            <div className="lcd-welcome-guidance">
              <IconContactless size={13} />
              <span>{termUi.contactlessGuidance}</span>
            </div>
            <div className="lcd-welcome-bar">
              <div className="lcd-lang-pills" role="group" aria-label="Language">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={lang === l.id ? 'lcd-pill active' : 'lcd-pill'}
                    aria-pressed={lang === l.id}
                    onClick={() => onLang(l.id)}
                  >
                    {l.short}
                  </button>
                ))}
              </div>
              <button type="button" className="lcd-pill" onClick={onStartCardless}>
                <IconQr size={12} />
                <span>{cardlessUi.actionBtn}</span>
              </button>
              <button
                type="button"
                className={voiceEnabled ? 'lcd-pill active' : 'lcd-pill'}
                aria-pressed={voiceEnabled}
                onClick={onToggleVoiceGuided}
              >
                <IconVolume size={12} />
                <span>{voiceEnabled ? p5Ui.voiceGuidedActiveBtn : p5Ui.voiceGuidedQuickBtn}</span>
              </button>
              <button type="button" className="lcd-pill" onClick={onOpenA11y}>
                <IconAccessibility size={12} />
                <span>{p5Ui.setupBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {model.lines.map((l, i) => {
              const displayLine = maskBalanceLines && i < 2 ? termUi.maskedValue : l || '\u00a0';
              return (
                <div key={i} className={i === 0 && model.entry ? 'lcd-entry' : 'lcd-line'}>
                  {displayLine}
                </div>
              );
            })}
            {model.tone === 'busy' && <div className="lcd-busy" aria-hidden="true" />}
          </>
        )}
      </div>
      {['2', '3', '4'].map((row, i) => (
        <Fragment key={row}>
          {sideKey('L' + row, i + 2)}
          <div className="opt-row" style={{ gridRow: i + 2 }}>
            {option('L' + row)}
            {option('R' + row)}
          </div>
          {sideKey('R' + row, i + 2)}
        </Fragment>
      ))}
      <div className="lcd-foot">{model.footer || '\u00a0'}</div>
    </div>
  );
}

function CardlessQrPanel({ challenge, lang, onOpenMobile, onCancel }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const ui = uiStrings(lang).cardless;

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const qr = useMemo(() => {
    if (!challenge?.qrPayload) return null;
    const matrix = encodeQrMatrix(challenge.qrPayload);
    return { size: matrix.size, path: qrSvgPaths(matrix) };
  }, [challenge]);

  if (!challenge || !qr) return null;
  const remainingSec = Math.max(0, Math.ceil((challenge.expiresAt - nowMs) / 1000));

  return (
    <div className="qr-card" aria-live="polite">
      <div className="qr-head">
        <strong>{ui.qrCardTitle}</strong>
        <span className={remainingSec <= 15 ? 'qr-timer warn' : 'qr-timer'}>
          {remainingSec > 0 ? ui.expiresIn(remainingSec) : ui.expiredLabel}
        </span>
      </div>
      <div className="qr-body">
        <svg
          className="qr-svg"
          viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
          role="img"
          aria-label={`QR ${challenge.tokenId}`}
        >
          <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#ffffff" rx="2" />
          <path d={qr.path} fill="#070b14" />
        </svg>
        <div className="qr-meta">
          <span className="config-label">{ui.tokenLabel}</span>
          <code className="qr-token">{challenge.tokenId}</code>
          <span className="qr-amount">{formatMoney(challenge.amountCents, challenge.currency)}</span>
          <div className="qr-actions">
            <button className="btn primary small" disabled={remainingSec <= 0} onClick={onOpenMobile}>
              {ui.openMobileBtn}
            </button>
            <button className="btn ghost small" onClick={onCancel}>
              {ui.cancelBtn}
            </button>
          </div>
        </div>
      </div>
      <p className="currency-note">{ui.securityNote}</p>
    </div>
  );
}

// Persistent physical ATM hardware fascia:
// Top row: Chip Card Reader + Contactless NFC Pad + Receipt Printer.
// Full-width bottom module: Dedicated Animated Cash Dispenser Outlet.
function HardwareBay({ atm, nowMs, termUi }) {
  const { screen, method, receiptPending, tamper, amountCents, currency, retractionRef } = atm.state;
  const hw = termUi.hardware;
  const profile = atm.cardProfile;
  const canChip = cardSupportsMethod(profile, 'chip');
  const canNfc = cardSupportsMethod(profile, 'nfc');
  const isIdle = screen === S.IDLE;
  const cardRemovedForDispense =
    screen === S.DISPENSING ||
    screen === S.TAKE_CASH ||
    screen === S.CASH_RETRACTED ||
    screen === S.PRINTING ||
    screen === S.RETAINED ||
    screen === S.CARD_FORGOTTEN;
  const cardInSlot =
    method === 'chip' && !isIdle && screen !== S.OUT_OF_SERVICE && screen !== S.GOODBYE && !cardRemovedForDispense;
  const cardWaitingRemoval = screen === S.RETURN_CARD || screen === S.TAKE_CARD;
  const cardRetained = screen === S.RETAINED || screen === S.CARD_FORGOTTEN;

  // Card reader slot state
  let cardLed = 'idle';
  let cardText = hw.cardSlotIdle;
  let cardVisual = 'empty';
  if (tamper || screen === S.OUT_OF_SERVICE) {
    cardLed = 'danger';
    cardText = hw.cardSlotAlarm;
  } else if (cardRetained) {
    cardLed = 'danger';
    cardText = hw.cardSlotRetained;
  } else if (cardWaitingRemoval) {
    cardLed = 'warn-blink';
    cardText = hw.cardSlotEject;
    cardVisual = 'ejected';
  } else if (cardInSlot) {
    cardLed = 'active';
    cardText = hw.cardSlotIn;
    cardVisual = 'inserted';
  } else if (isIdle && canChip) {
    cardLed = 'ready-blink';
    cardText = hw.cardSlotIdle;
  }

  // NFC contactless state
  let nfcLed = 'idle';
  let nfcText = hw.nfcIdle;
  if (!isIdle) {
    nfcLed = method === 'nfc' ? 'active' : 'idle';
    nfcText = method === 'nfc' ? hw.nfcSuccess : hw.nfcBusy;
  } else if (atm.nfcStatus === 'reading') {
    nfcLed = 'ready-blink';
    nfcText = hw.nfcReading;
  } else if (atm.nfcStatus === 'unsupported') {
    nfcLed = 'warn';
    nfcText = hw.nfcUnsupported;
  } else if (atm.nfcStatus === 'failed') {
    nfcLed = 'danger';
    nfcText = hw.nfcFailed;
  } else if (canNfc) {
    nfcLed = 'ready';
    nfcText = hw.nfcIdle;
  } else {
    nfcLed = 'idle';
    nfcText = hw.nfcUnsupported;
  }

  // Receipt printer state
  let rcptLed = 'idle';
  let rcptText = hw.receiptIdle;
  if (screen === S.PRINTING) {
    rcptLed = 'ready-blink';
    rcptText = hw.receiptPrinting;
  } else if (receiptPending) {
    rcptLed = 'active';
    rcptText = hw.receiptReady;
  }

  const cardActionEnabled = (isIdle && canChip && !tamper) || cardWaitingRemoval;
  const nfcActionEnabled = isIdle && !tamper && atm.nfcStatus !== 'reading';

  return (
    <div className="hw-fascia" role="region" aria-label="ATM Hardware Modules">
      <div className="hw-bay">
        {/* 1. Physical Chip Card Slot */}
        <div className={`hw-slot ${cardWaitingRemoval ? 'highlight' : ''}`}>
          <div className="hw-slot-head">
            <span className="hw-slot-title">
              <IconCard size={14} />
              {hw.cardSlotTitle}
            </span>
            <span className={`led led-${cardLed}`} aria-hidden="true" />
          </div>
          <div className={`card-throat state-${cardVisual}`} aria-hidden="true">
            <span className="card-throat-slit" />
            {(cardVisual === 'inserted' || cardVisual === 'ejected') && <span className="card-stub" />}
          </div>
          <button
            type="button"
            className={`hw-slot-btn ${cardWaitingRemoval ? 'primary' : ''}`}
            disabled={!cardActionEnabled}
            onClick={() => (cardWaitingRemoval ? atm.takeCard() : atm.insertCard('chip'))}
          >
            {cardText}
          </button>
        </div>

        {/* 2. Contactless (NFC) Reader Pad */}
        <div className={`hw-slot ${atm.nfcStatus === 'failed' || atm.nfcStatus === 'unsupported' ? 'warn-border' : ''}`}>
          <div className="hw-slot-head">
            <span className="hw-slot-title">
              <IconContactless size={14} />
              {hw.nfcTitle}
            </span>
            <span className={`led led-${nfcLed}`} aria-hidden="true" />
          </div>
          <button
            type="button"
            className={`hw-slot-btn ${isIdle && !canChip && canNfc ? 'primary' : ''}`}
            disabled={!nfcActionEnabled}
            onClick={() => atm.insertCard('nfc')}
          >
            {atm.nfcStatus === 'failed' ? hw.nfcRetry : nfcText}
          </button>
          {isIdle && canNfc && atm.nfcStatus !== 'reading' && (
            <button type="button" className="hw-micro-link" onClick={atm.simulateNfcFailure}>
              {hw.nfcSimFail}
            </button>
          )}
        </div>
      </div>

      {/* 3. Full-width Animated Physical Cash Dispenser Outlet */}
      <CashDispenser
        screen={screen}
        amountCents={amountCents}
        currency={currency}
        dispensedNotes={atm.dispensedNotes}
        cashDeadline={atm.cashDeadline}
        nowMs={nowMs}
        retractionRef={retractionRef}
        lang={atm.state.lang}
        timeExtended={atm.state.timeExtended}
        onCollectCash={atm.takeCash}
        onRetractNow={atm.retractCashNow}
        onExtendTime={atm.extendCashTime}
      />

      {/* 4. Receipt Printer Outlet */}
      <div className={`hw-slot receipt-outlet ${receiptPending ? 'highlight' : ''}`}>
        <div className="hw-slot-head">
          <span className="hw-slot-title">
            <IconPrinter size={14} />
            {hw.receiptTitle}
          </span>
          <div className="receipt-outlet-right">
            {receiptPending && <span className="receipt-stub" aria-hidden="true" />}
            <span className={`led led-${rcptLed}`} aria-hidden="true" />
          </div>
        </div>
        <button
          type="button"
          className={`hw-slot-btn ${receiptPending ? 'primary' : ''}`}
          disabled={!receiptPending}
          onClick={atm.takeReceipt}
        >
          {rcptText}
        </button>
      </div>
    </div>
  );
}

export default function Operator({ atm, onOpenA11y }) {
  const [now, setNow] = useState(() => new Date());
  const [revealBalance, setRevealBalance] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const lang = atm.state.lang;
  const currency = atm.state.currency;
  const allUi = uiStrings(lang);
  const ui = allUi.operator;
  const a11yUi = allUi.a11y;
  const cardlessUi = allUi.cardless;
  const termUi = allUi.terminal;
  const t = strings(lang);
  const cur = getCurrency(currency);
  const profile = atm.cardProfile;
  const profileMeta = ui.cardSelector.profiles[profile.id];
  const privacyOn = atm.prefs.privacyMode;

  if (!atm.ready) return <p className="muted">{ui.generating}</p>;

  const showHistory = atm.accountSnapshot?.recent?.length > 0;
  const guideText = a11yUi.guides[atm.state.screen] || atm.model.title;
  const fastMinor = toMinorUnits(cur.fastCashMajor, cur.code);
  const isPinScreen = atm.state.screen === S.PIN || atm.state.screen === S.NEW_PIN || atm.state.screen === S.CONFIRM_PIN;

  const statusTone = atm.state.tamper ? 'danger' : atm.isOnline ? 'ok' : 'warn';
  const statusLabel = atm.state.tamper
    ? termUi.statusTamper
    : atm.isOnline
      ? termUi.statusOnline
      : termUi.statusOffline;

  const maskIfPrivate = (formatted) => (privacyOn ? termUi.maskedValue : formatted);

  return (
    <div className="operator">
      {/* Persistent Physical ATM Terminal Chassis */}
      <section id="atm-terminal" tabIndex={-1} className="atm-chassis" aria-label={termUi.bankLabel}>
        <header className="atm-bezel-head">
          <div className="atm-bezel-brand">
            <IconShield size={15} className="accent-ico" />
            <span>{termUi.bankLabel}</span>
            <span className={`terminal-status tone-${statusTone}`}>
              {atm.state.tamper ? (
                <IconAlert size={11} />
              ) : atm.isOnline ? (
                <IconWifi size={11} />
              ) : (
                <IconWifiOff size={11} />
              )}
              {statusLabel}
            </span>
          </div>

          <div className="atm-bezel-actions">
            <button
              type="button"
              className={privacyOn ? 'bezel-btn active' : 'bezel-btn'}
              aria-pressed={privacyOn}
              title={privacyOn ? termUi.exitPrivacy : termUi.privacyOff}
              onClick={() => {
                setRevealBalance(false);
                atm.updatePrefs({ privacyMode: !privacyOn });
              }}
            >
              {privacyOn ? <IconEyeOff size={13} /> : <IconEye size={13} />}
              <span>{privacyOn ? termUi.privacyOn : termUi.privacyOff}</span>
            </button>
            <button
              type="button"
              className="bezel-btn"
              title={a11yUi.buttonTitle}
              aria-label={a11yUi.buttonLabel}
              onClick={onOpenA11y}
            >
              <IconAccessibility size={13} />
            </button>
          </div>
        </header>

        {privacyOn && (
          <div className="privacy-strip" role="status">
            <IconEyeOff size={13} />
            <span>{termUi.privacyActiveBanner}</span>
            <button
              type="button"
              className="hw-micro-link"
              onClick={() => {
                setRevealBalance(false);
                atm.updatePrefs({ privacyMode: false });
              }}
            >
              {termUi.exitPrivacy}
            </button>
          </div>
        )}

        <VoiceGuidanceBar atm={atm} lang={lang} />

        {(atm.prefs.visualCaptions || atm.prefs.accessibleMode) && atm.srAnnouncement && (
          <div className="live-caption-strip" role="status" aria-live="polite">
            <span className="config-label">{allUi.phase6.captionsLabel}</span>
            <p>{atm.srAnnouncement}</p>
          </div>
        )}

        {atm.prefs.accessibleMode && (
          <div className="a11y-guide" role="status" aria-live="polite">
            <div>
              <span className="config-label">{a11yUi.guideTitle}</span>
              <p>{guideText}</p>
            </div>
            {atm.prefs.voiceEnabled && (
              <button type="button" className="btn ghost small" onClick={atm.speakCurrentPrompt}>
                <IconVolume size={13} />
                <span>{a11yUi.voiceRepeatBtn}</span>
              </button>
            )}
          </div>
        )}

        <TransactionStepper screen={atm.state.screen} stages={termUi.stages} />

        {/* Main Display: renders interactive Face Verification screen when in BIOMETRIC_SIM, or standard ATM LCD Mirror */}
        {atm.state.screen === S.BIOMETRIC_SIM ? (
          <BiometricVerification
            lang={lang}
            onMatch={() => atm.chooseOption('bioMatch')}
            onMismatch={() => atm.chooseOption('bioFail')}
            onUsePin={() => atm.chooseOption('usePin')}
            onAnnounce={atm.announceEvent}
          />
        ) : (
          <Mirror
            model={atm.model}
            state={atm.state}
            lang={lang}
            now={now}
            privacyMode={privacyOn}
            voiceEnabled={atm.prefs.voiceEnabled}
            revealBalance={revealBalance}
            onSlot={atm.pressSlot}
            onLang={atm.setLanguage}
            onToggleVoiceGuided={() =>
              atm.updatePrefs({
                voiceEnabled: !atm.prefs.voiceEnabled,
                accessibleMode: !atm.prefs.voiceEnabled ? true : atm.prefs.accessibleMode,
              })
            }
            onOpenA11y={onOpenA11y}
            onStartCardless={atm.startCardless}
            termUi={termUi}
            ui={ui}
            cardlessUi={cardlessUi}
            p5Ui={allUi.phase5}
          />
        )}

        {isPinScreen && (
          <div className="security-reminder" role="note">
            <IconShield size={14} />
            <span>{termUi.privacyPinReminder}</span>
          </div>
        )}

        {atm.state.screen === S.PIN && (
          <div className="hw-actions">
            <button
              type="button"
              className="btn ghost small"
              onClick={() => atm.chooseOption('biometric')}
            >
              <IconFingerprint size={14} />
              <span>{allUi.biometricFace.heading} ({allUi.biometricFace.simBadge})</span>
            </button>
          </div>
        )}

        {atm.state.screen === S.BALANCE && privacyOn && (
          <div className="hw-actions">
            <button
              type="button"
              className="btn ghost small"
              onClick={() => setRevealBalance((v) => !v)}
            >
              {revealBalance ? <IconEyeOff size={13} /> : <IconEye size={13} />}
              <span>{revealBalance ? termUi.hideBalance : termUi.revealOnce}</span>
            </button>
          </div>
        )}

        {atm.state.screen === S.MENU && (
          <div className="quick-bar" aria-label={termUi.quick.title}>
            <span className="quick-title">
              <IconZap size={12} />
              {termUi.quick.title}
            </span>
            <div className="quick-btns">
              <button
                type="button"
                className="btn ghost small"
                onClick={() => atm.quickWithdraw(fastMinor)}
              >
                {termUi.quick.fastCash(formatWhole(cur.fastCashMajor, cur.code))}
              </button>
              {atm.lastWithdrawalAmount && atm.lastWithdrawalAmount !== fastMinor && (
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => atm.quickWithdraw(atm.lastWithdrawalAmount)}
                >
                  <IconRefresh size={12} />
                  <span>{termUi.quick.repeatLast(formatMoney(atm.lastWithdrawalAmount, cur.code))}</span>
                </button>
              )}
              <button
                type="button"
                className="btn ghost small"
                onClick={() => atm.chooseOption('deposit')}
              >
                {termUi.quick.depositShortcut}
              </button>
            </div>
          </div>
        )}

        {atm.state.screen === S.PIN_ERROR && (
          <div className="pin-attempt-banner" role="alert">
            <IconAlert size={14} />
            <span>
              {atm.state.remaining === 1 ? allUi.phase6.pinSecondAttemptHint : allUi.phase6.pinFirstAttemptHint}
            </span>
          </div>
        )}

        {(atm.state.screen === S.CARD_BLOCKED || atm.state.screen === S.RETAINED) && (
          <div className="pin-lockout-banner" role="alert">
            <IconAlert size={15} />
            <span>{allUi.phase6.pinLockoutBanner}</span>
          </div>
        )}

        {atm.state.screen === S.CARDLESS_QR && atm.state.data && (
          <CardlessQrPanel
            challenge={atm.state.data}
            lang={lang}
            onOpenMobile={() => atm.setMobileOpen(true)}
            onCancel={() => atm.pressKey('cancel')}
          />
        )}

        {/* Persistent Physical Hardware Fascia */}
        <HardwareBay atm={atm} nowMs={now.getTime()} termUi={termUi} />

        {/* Persistent Stainless-Steel EPP Keypad */}
        <div className="keypad" role="group" aria-label={ui.pinPadAria}>
          {KEYS.flat().map((k, i) =>
            k ? (
              <button
                key={i}
                className={`key key-${k} ${k === '5' ? 'key-tactile' : ''}`}
                onClick={() => atm.pressKey(k)}
              >
                {ui.keyLabels[k] || k}
              </button>
            ) : (
              <span key={i} className="key blank" aria-hidden="true" />
            ),
          )}
        </div>
      </section>

      {/* Simulator Configuration & Ledger Controls (clearly separated from physical ATM chassis) */}
      <div className="config-card">
        <div className="section-kicker">{termUi.simulatorControls}</div>
        <div className="config-row">
          <label className="config-field">
            <span className="config-label">{ui.cardSelector.label}</span>
            <select
              aria-label={ui.cardSelector.label}
              value={atm.state.cardId}
              disabled={atm.cardLocked}
              title={atm.cardLocked ? ui.cardSelector.lockedHint : undefined}
              onChange={(e) => atm.setCardId(e.target.value)}
            >
              {CARD_PROFILES.map((c) => (
                <option key={c.id} value={c.id}>
                  {ui.cardSelector.profiles[c.id]?.name || c.id}
                </option>
              ))}
            </select>
          </label>

          <label className="config-field">
            <span className="config-label">{ui.currencySelector.label}</span>
            <select
              aria-label={ui.currencySelector.label}
              value={currency}
              disabled={atm.currencyLocked}
              title={atm.currencyLocked ? ui.currencySelector.lockedHint : undefined}
              onChange={(e) => atm.setCurrency(e.target.value)}
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.symbol}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="card-meta" style={{ borderLeftColor: profile.accent }}>
          <div className="card-meta-head">
            <span className="card-pan">{maskPan(profile.pan)}</span>
            <span className={profile.simulatedCrypto ? 'card-badge crypto' : 'card-badge'}>
              {profileMeta?.badge}
            </span>
          </div>
          <p className="card-summary">{profileMeta?.summary}</p>
          {profile.simulatedCrypto && (
            <div className="crypto-ref">
              <div className="crypto-ref-title">
                <span>{ui.cardSelector.cryptoRefLabel}</span>
              </div>
              <div className="crypto-ref-chips">
                {profile.cryptoReference.map((item) => (
                  <span key={item.asset} className="crypto-chip">
                    {privacyOn ? '••• ' : `${item.amount} `}
                    {item.asset}
                  </span>
                ))}
              </div>
              <p className="crypto-disclaimer">{ui.cardSelector.cryptoDisclaimer}</p>
            </div>
          )}
        </div>

        {!atm.prefs.accessibleMode && <p className="currency-note">{ui.currencySelector.note}</p>}

        {atm.accountSnapshot?.blocked && (
          <div className="operator-recovery-box" role="note">
            <div className="operator-recovery-head">
              <strong>{allUi.phase6.operatorRecoveryTitle}</strong>
              <button type="button" className="btn ghost small" onClick={atm.unblockCard}>
                <IconRefresh size={13} />
                <span>{termUi.safeRecoveryBtn}</span>
              </button>
            </div>
            <p>{allUi.phase6.operatorRecoveryNote}</p>
          </div>
        )}
      </div>

      <dl className="facts">
        <div>
          <dt>{ui.facts.session}</dt>
          <dd>{ui.screens[atm.state.screen] || atm.state.screen.replace(/_/g, ' ').toLowerCase()}</dd>
        </div>
        <div>
          <dt>{ui.facts.currency}</dt>
          <dd>
            {cur.code} ({cur.symbol}) · {cur.name}
          </dd>
        </div>
        {atm.accountSnapshot && (
          <div>
            <dt>{ui.facts.balances}</dt>
            <dd className="balance-list">
              <span>
                {t.CHECKING}: {maskIfPrivate(formatMoney(atm.accountSnapshot.checking.available, cur.code))}
              </span>
              <span>
                {t.SAVINGS}: {maskIfPrivate(formatMoney(atm.accountSnapshot.savings.available, cur.code))}
              </span>
            </dd>
          </div>
        )}
        {!atm.prefs.accessibleMode && (
          <>
            <div>
              <dt>{ui.facts.cassettes}</dt>
              <dd>
                {Object.entries(atm.cassettes)
                  .sort((a, b) => Number(b[0]) - Number(a[0]))
                  .map(([d, n]) => `${formatDenomination(Number(d), cur.code)}×${n}`)
                  .join('  ')}
              </dd>
            </div>
            <div>
              <dt>{ui.facts.keyboard}</dt>
              <dd>
                {ui.facts.keyboardDigits} · <kbd>Enter</kbd> · <kbd>Backspace</kbd> {ui.facts.keyboardClear} · <kbd>Esc</kbd>{' '}
                {ui.facts.keyboardCancel}
              </dd>
            </div>
          </>
        )}
      </dl>

      {showHistory && (
        <div className="history-card">
          <div className="history-head">
            <span>{ui.facts.recentTx}</span>
            <span className="history-acct">{t[atm.accountSnapshot.accountKey]}</span>
          </div>
          <ul className="history-list">
            {atm.accountSnapshot.recent.slice(0, 5).map((r, idx) => (
              <li key={`${r.date}-${r.desc}-${r.amount}-${idx}`} className="history-item">
                <div className="history-left">
                  <span className="history-desc">{translateTxDesc(lang, r.desc)}</span>
                  <span className="history-date">
                    {r.date} · <code>{r.currency}</code>
                  </span>
                </div>
                <span className={r.amount >= 0 ? 'history-amt pos' : 'history-amt neg'}>
                  {privacyOn
                    ? termUi.maskedValue
                    : `${r.amount >= 0 ? '+' : ''}${formatMoney(r.amount, r.currency)}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
