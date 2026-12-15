import { useEffect } from 'react';
import { uiStrings } from '../core/i18n-ui.js';

export default function Tour({ chapters, lang, index, onIndex, rig, onFinish }) {
  const ch = chapters[index];
  const ui = uiStrings(lang).tour;

  // Play the chapter in 3D: frame the camera, set the screen, run the demo.
  useEffect(() => {
    if (!rig || !ch) return;
    let live = true;
    rig.reset();
    rig.hideCard();
    rig.renderScreen(ch.screen);
    // On wide stages the chapter card covers the left; slide the subject to the right of it.
    const wide = window.matchMedia('(min-width: 1100px)').matches;
    rig.look(ch.shot, 1500, { shift: wide ? 0.2 : 0 });
    const t = setTimeout(() => live && ch.run?.(rig, () => live), 900);
    return () => {
      live = false;
      clearTimeout(t);
      ch.leave?.(rig);
    };
  }, [rig, ch]);

  return (
    <div className="chapter-card" key={`${ch.id}-${lang}`}>
      <div className="chapter-meta">
        <span className="kicker">{ch.kicker}</span>
        <span className="count">
          {index + 1} / {chapters.length}
        </span>
      </div>
      <h1>{ch.title}</h1>
      <p>{ch.body}</p>
      <ul className="points">
        {ch.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="chapter-nav">
        <button className="btn ghost" onClick={() => onIndex(index - 1)} disabled={index === 0}>
          {ui.back}
        </button>
        <div className="dots" aria-hidden="true">
          {chapters.map((c, i) => (
            <span key={c.id} className={i === index ? 'dot on' : i < index ? 'dot seen' : 'dot'} />
          ))}
        </div>
        {ch.cta ? (
          <div className="cta">
            <button className="btn ghost" onClick={() => onFinish('attack')}>
              {ui.attackLab}
            </button>
            <button className="btn primary" onClick={() => onFinish('use')}>
              {ui.useAtm}
            </button>
          </div>
        ) : (
          <button className="btn primary" onClick={() => onIndex(index + 1)}>
            {ui.next}
          </button>
        )}
      </div>
    </div>
  );
}

export function ChapterList({ chapters, lang, index, onIndex, onSkip }) {
  const ui = uiStrings(lang).tour;

  return (
    <div className="chapter-list">
      <h2>{ui.title}</h2>
      <p className="muted">{ui.subtitle}</p>
      <ol>
        {chapters.map((c, i) => (
          <li key={c.id}>
            <button className={i === index ? 'chapter-link active' : 'chapter-link'} onClick={() => onIndex(i)}>
              <span className="num">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <span className="kicker">{c.kicker}</span>
                <span className="link-title">{c.title}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button className="btn primary block" onClick={onSkip}>
        {ui.skip}
      </button>
    </div>
  );
}
