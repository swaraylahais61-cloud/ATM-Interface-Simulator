import { useState } from 'react';
import { uiStrings } from '../core/i18n-ui.js';
import { IconReceipt } from './Icons.jsx';

export default function Journal({ atm }) {
  const [result, setResult] = useState(null);
  const allUi = uiStrings(atm.state.lang);
  const ui = allUi.journal;
  const receiptUi = allUi.receipt;
  const entries = [...atm.journal].reverse();
  const receiptRefs = new Set((atm.receipts || []).map((r) => r.ref));

  const verify = async () => setResult(await atm.verifyJournal());
  const tamper = async () => {
    await atm.tamperJournal();
    setResult(null);
  };

  return (
    <div className="journal">
      <div className="panel-head">
        <div>
          <h2>{ui.title}</h2>
          <p className="muted">{ui.subtitle}</p>
        </div>
      </div>
      <div className="journal-actions">
        <button className="btn primary small" onClick={verify}>
          {ui.verify}
        </button>
        <button className="btn ghost small" onClick={tamper} disabled={atm.journal.length < 2}>
          {ui.tamper}
        </button>
      </div>
      {result && (
        <p className={result.ok ? 'verdict ok' : 'verdict bad'} role="status">
          {result.ok ? ui.verifiedAll(atm.journal.length) : ui.brokenAt(result.brokenAt)}
        </p>
      )}
      <ol className="entries">
        {entries.map((e) => (
          <li key={e.seq} className={result && !result.ok && e.seq >= result.brokenAt ? 'entry broken' : 'entry'}>
            <div className="entry-head">
              <span className="seq">#{e.seq}</span>
              <strong>{e.kind.replace(/_/g, ' ')}</strong>
              <time>{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
            </div>
            {e.detail && <div className="entry-detail">{e.detail}</div>}
            {e.receiptRef && receiptRefs.has(e.receiptRef) && (
              <div className="entry-actions">
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => atm.openReceiptByRef(e.receiptRef)}
                >
                  <IconReceipt size={13} />
                  <span>{receiptUi.viewReceiptBtn}</span>
                </button>
              </div>
            )}
            <code className="hash" title={e.hash}>
              {e.hash.slice(0, 20)}… ← {e.prev.slice(0, 8)}
            </code>
          </li>
        ))}
      </ol>
    </div>
  );
}
