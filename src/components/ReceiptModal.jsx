import { useCallback, useEffect, useRef } from 'react';
import { uiStrings } from '../core/i18n-ui.js';
import { formatReceiptView } from '../core/receipts.js';
import { IconPrinter } from './Icons.jsx';

export default function ReceiptModal({ receipt, lang, onClose }) {
  const dialogRef = useRef(null);
  const prevFocusRef = useRef(null);

  const handleClose = useCallback(() => {
    onClose();
    if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
      prevFocusRef.current.focus();
    }
  }, [onClose]);

  useEffect(() => {
    if (!receipt) return;
    prevFocusRef.current = document.activeElement;
    requestAnimationFrame(() => dialogRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [receipt, handleClose]);

  if (!receipt) return null;

  const ui = uiStrings(lang).receipt;
  const view = formatReceiptView(receipt, lang);

  return (
    <div className="modal-backdrop receipt-backdrop" role="presentation" onClick={handleClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-card receipt-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head no-print">
          <h2 id="receipt-dialog-title">{ui.modalTitle}</h2>
          <button className="btn ghost small" onClick={handleClose}>
            {ui.closeBtn}
          </button>
        </div>

        <article className="receipt-sheet" aria-label={ui.modalTitle}>
          <header className="receipt-header">
            <div className="receipt-bank">{view.bankName}</div>
            <div className="receipt-sub">{view.subtitle}</div>
          </header>

          <dl className="receipt-grid">
            <div>
              <dt>{view.labels.reference}</dt>
              <dd>{view.ref}</dd>
            </div>
            <div>
              <dt>{view.labels.date}</dt>
              <dd>{view.dateText}</dd>
            </div>
            <div>
              <dt>{view.labels.terminal}</dt>
              <dd>{view.terminalId}</dd>
            </div>
            <div>
              <dt>{view.labels.type}</dt>
              <dd>{view.txTypeLabel}</dd>
            </div>
            <div>
              <dt>{view.labels.method}</dt>
              <dd>{view.methodLabel}</dd>
            </div>
            <div>
              <dt>{view.labels.account}</dt>
              <dd>{view.accountLabel}</dd>
            </div>
            <div>
              <dt>{view.labels.cardRef}</dt>
              <dd>{view.maskedRef}</dd>
            </div>
            <div>
              <dt>{view.labels.currency}</dt>
              <dd>{view.currency}</dd>
            </div>
            <div className="receipt-total">
              <dt>{view.labels.amount}</dt>
              <dd>{view.signedAmount}</dd>
            </div>
            {view.balanceFormatted && (
              <div>
                <dt>{view.labels.balance}</dt>
                <dd>{view.balanceFormatted}</dd>
              </div>
            )}
            <div>
              <dt>{view.labels.status}</dt>
              <dd className="receipt-status">{view.statusLabel}</dd>
            </div>
          </dl>

          {!receipt.paperRequested && <p className="receipt-note">{ui.noPaperNote}</p>}
          <footer className="receipt-footer">
            <p>{view.footerNotice}</p>
            <p className="receipt-privacy">{view.privacyNotice}</p>
          </footer>
        </article>

        <div className="modal-actions no-print">
          <button className="btn primary" onClick={() => window.print()}>
            <IconPrinter size={14} />
            <span>{ui.printBtn}</span>
          </button>
          <button className="btn ghost" onClick={handleClose}>
            {ui.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
