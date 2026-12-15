import { useState } from 'react';
import { uiStrings } from '../core/i18n-ui.js';
import { INTERACTIVE, S } from '../core/machine.js';

function Attack({ title, children, action }) {
  return (
    <section className="attack">
      <div className="attack-head">
        <h3>{title}</h3>
        {action}
      </div>
      <p>{children}</p>
    </section>
  );
}

export default function AttackLab({ atm }) {
  const [busy, setBusy] = useState(false);
  const allUi = uiStrings(atm.state.lang);
  const ui = allUi.attackLab;
  const ui3 = allUi.attackLabPhase3;
  const p6 = allUi.phase6;
  const canTimeout = INTERACTIVE.has(atm.state.screen) && !atm.state.busy;
  const canRetract = atm.state.screen === S.TAKE_CASH;
  const canReadFail = atm.state.screen === S.IDLE && !atm.attack.skimmer;
  const run = (fn) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="attack-lab">
      <div className="panel-head">
        <div>
          <h2>{ui.title}</h2>
          <p className="muted">{ui.subtitle}</p>
        </div>
      </div>

      <Attack
        title={ui.skimmerTitle}
        action={
          <label className="switch">
            <input type="checkbox" checked={atm.attack.skimmer} onChange={(e) => atm.setSkimmer(e.target.checked)} />
            <span>{atm.attack.skimmer ? ui.skimmerOn : ui.skimmerOff}</span>
          </label>
        }
      >
        {ui.skimmerBody}
      </Attack>

      <Attack
        title={ui.pinholeTitle}
        action={
          <label className="switch">
            <input type="checkbox" checked={atm.attack.pinhole} onChange={(e) => atm.setPinhole(e.target.checked)} />
            <span>{atm.attack.pinhole ? ui.pinholeOn : ui.pinholeOff}</span>
          </label>
        }
      >
        {ui.pinholeBody}
      </Attack>

      <Attack
        title={ui.bruteForceTitle}
        action={
          <button className="btn danger small" disabled={busy || atm.attack.skimmer} onClick={run(atm.bruteForce)}>
            {ui.bruteForceRun}
          </button>
        }
      >
        {ui.bruteForceBody}
      </Attack>

      <Attack
        title={ui.replayTitle}
        action={
          <button className="btn danger small" disabled={busy} onClick={run(atm.replayAttack)}>
            {ui.replayRun}
          </button>
        }
      >
        {ui.replayBody}
      </Attack>

      <Attack
        title={ui.tamperTitle}
        action={
          <button
            className="btn danger small"
            disabled={busy}
            onClick={run(async () => {
              await atm.tamperJournal();
              await atm.verifyJournal();
            })}
          >
            {ui.tamperRun}
          </button>
        }
      >
        {ui.tamperBody}
      </Attack>

      <Attack
        title={ui3.timeoutTitle}
        action={
          <button
            className="btn ghost small"
            disabled={busy || !canTimeout}
            onClick={atm.triggerInactivityTimeout}
          >
            {ui3.timeoutRun}
          </button>
        }
      >
        {ui3.timeoutBody}
      </Attack>

      <Attack
        title={ui3.retractTitle}
        action={
          <button
            className="btn danger small"
            disabled={busy || !canRetract}
            onClick={atm.retractCashNow}
          >
            {ui3.retractRun}
          </button>
        }
      >
        {ui3.retractBody}
      </Attack>

      <Attack
        title={p6.simCardReadFailTitle}
        action={
          <button
            className="btn ghost small"
            disabled={busy || !canReadFail}
            onClick={atm.simulateCardReadError}
          >
            {p6.simCardReadFailBtn}
          </button>
        }
      >
        {p6.simCardReadFailBody}
      </Attack>

      <div className="operator-recovery-box">
        <div className="operator-recovery-head">
          <strong>{p6.operatorRecoveryTitle}</strong>
        </div>
        <p>{p6.operatorRecoveryNote}</p>
        <div className="lab-reset">
          <button className="btn ghost small" onClick={atm.unblockCard}>
            {ui.unblockCard}
          </button>
          <button className="btn ghost small" onClick={atm.reset}>
            {ui.resetSession}
          </button>
        </div>
      </div>
    </div>
  );
}
