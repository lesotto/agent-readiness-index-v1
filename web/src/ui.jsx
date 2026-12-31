import React from 'react';
import { date } from './lib/format.js';

export const LAYERS = [
  { id: 'discover', name: 'Discover', q: 'Can an agent find you?' },
  { id: 'read', name: 'Read', q: 'Can it read you without a browser?' },
  { id: 'act', name: 'Act', q: 'Can it do something on your behalf?' },
  { id: 'pay', name: 'Pay', q: 'Can it pay, or license, cleanly?' },
];

export function Icon({ name, className = 'icon' }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const paths = {
    menu: <path d="M4 7h16M4 12h16M4 17h16" {...p} />,
    close: <path d="M6 6l12 12M18 6L6 18" {...p} />,
    arrow: <path d="M5 12h14M13 6l6 6-6 6" {...p} />,
    back: <path d="M19 12H5M11 6l-6 6 6 6" {...p} />,
    ext: <path d="M14 5h5v5M19 5l-8 8M18 14v5H5V6h5" {...p} />,
    sort: <path d="M8 10l4-4 4 4M8 14l4 4 4-4" {...p} />,
    up: <path d="M7 14l5-5 5 5" {...p} />,
    down: <path d="M7 10l5 5 5-5" {...p} />,
    moon: <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" {...p} />,
    sun: <g {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></g>,
    lock: <g {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></g>,
    download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" {...p} />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" {...p} />,
    play: <path d="M8 5l11 7-11 7z" {...p} />,
    step: <path d="M6 5v14M10 5l9 7-9 7z" {...p} />,
    reset: <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" {...p} />,
    search: <g {...p}><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></g>,
  };
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
      <path d="M7 17V12M12 17V7M17 17v-3" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Bar({ pct, thin, label }) {
  const v = Math.max(0, Math.min(100, pct || 0));
  return (
    <div className={'bar' + (thin ? ' thin' : '')} role="img" aria-label={label || `${v} percent`}>
      <i style={{ width: v + '%' }} />
    </div>
  );
}

export function ScoreCell({ score }) {
  if (score == null) return <span className="faint">No score</span>;
  return <div className="scorecell"><Bar pct={score} thin label={`Score ${score} of 100`} /><b>{score}</b></div>;
}

export function Grade({ g, big }) {
  if (!g) return <span className="faint">—</span>;
  return <span className={'grade' + (big ? ' big' : '')} aria-label={`Grade ${g}`}>{g}</span>;
}

const STATUS = { pass: ['pass', 'Pass'], warn: ['warn', 'Partial'], fail: ['fail', 'Fail'], na: ['', 'Not applicable'] };
export function StatusPill({ s, label }) {
  const [cls, t0] = STATUS[s] || ['', s || 'Unknown'];
  const txt = label || t0;
  return <span className={'pill ' + cls}><span className="dot" />{txt}</span>;
}

const STANCE = {
  open: ['pass', 'Open'],
  mixed: ['warn', 'Mixed'],
  challenged: ['fail', 'Challenged'],
  blocked: ['fail', 'Blocked'],
  unknown: ['', 'No policy'],
};
export function StancePill({ s }) {
  if (!s) return <span className="faint">—</span>;
  const [cls, txt] = STANCE[s] || ['', s];
  return <span className={'pill ' + cls}><span className="dot" />{txt}</span>;
}

const RSTATUS = { complete: null, unreachable: 'Unreachable', blocked: 'Refused our scanner', error: 'Scan error', invalid: 'Invalid page' };
export function ResultStatus({ s }) {
  if (!s || s === 'complete') return null;
  return <span className={'pill ' + (s === 'blocked' ? 'fail' : 'warn')}><span className="dot" />{RSTATUS[s] || s}</span>;
}

export function Kind({ k }) {
  if (!k) return null;
  return <span className={'kind ' + k}>{k}</span>;
}

export function Src({ s }) {
  if (!s) return null;
  if (typeof s === 'string') return <a href={s} target="_blank" rel="noopener noreferrer">{s}</a>;
  if (!s.url) return <span>{s.name}</span>;
  return <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name || s.url}</a>;
}

export function Sources({ list }) {
  if (!list || !list.length) return null;
  return <div className="srcs"><span>Sources:</span>{list.map((s, i) => <Src key={i} s={s} />)}</div>;
}

export function Section({ title, note, children, id, right }) {
  return (
    <section className="section" id={id}>
      <div className="sh">
        <div><h2>{title}</h2>{note && <p style={{ marginTop: 4 }}>{note}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Pending({ what = 'This section', status, compact }) {
  if (status === 'loading') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-busy="true" aria-label="Loading">
        <div className="skel" style={{ height: 18, width: '40%' }} />
        {!compact && <div className="skel" style={{ height: 90 }} />}
      </div>
    );
  }
  return (
    <div className="state" role="status">
      <b>{what} is in progress</b>
      <span>{status === 'error' ? 'The data could not be loaded right now. Try again shortly.' : 'The team is still preparing this data. It will appear here as soon as it is ready.'}</span>
    </div>
  );
}

export function Tiles({ tiles }) {
  if (!tiles || !tiles.length) return null;
  return (
    <div className="tiles">
      {tiles.map((t, i) => (
        <div className="tile" key={i}><div className="v">{t.value}</div><div className="l">{t.label}</div></div>
      ))}
    </div>
  );
}

export function Evidence({ items }) {
  if (!items || !items.length) return null;
  return (
    <div className="card pad">
      <div className="evidence">
        {items.map((m, i) => (
          <div className="ev" key={i}>
            <div><Kind k={m.kind} /></div>
            <div>
              <p>{m.claim}</p>
              <div className="src">
                {m.url ? <a href={m.url} target="_blank" rel="noopener noreferrer">{m.source || m.url}</a> : m.source}
                {m.date ? <span> · {date(m.date)}</span> : null}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Actions({ items }) {
  if (!items || !items.length) return null;
  return <div className="card pad"><ol className="actions">{items.map((a, i) => <li key={i}><span>{a}</span></li>)}</ol></div>;
}

export function Limits({ items }) {
  if (!items || !items.length) return null;
  return <div className="card pad"><ul className="limits">{items.map((a, i) => <li key={i}>{a}</li>)}</ul></div>;
}

export function Paras({ text, className = 'prose' }) {
  if (!text) return null;
  const parts = String(text).split(/\n{2,}/);
  return parts.map((p, i) => <p className={className} key={i}>{p}</p>);
}

export function ReadSplit({ s, compact }) {
  if (!s || !s.total) return null;
  const parts = [
    { k: 'own', n: s.readOwn, label: 'Our scanner' },
    { k: 'second', n: s.readSecond, label: 'Second read only' },
    { k: 'both', n: s.refusedBoth, label: 'Refused both' },
  ];
  const other = Math.max(0, s.total - s.readOwn - s.readSecond - s.refusedBoth);
  return (
    <div className={'split' + (compact ? ' compact' : '')}>
      <div className="split-bar" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(', ') + (other ? `, other ${other}` : '') + ` of ${s.total}`}>
        {parts.map((p) => p.n > 0 && <i key={p.k} className={p.k} style={{ flexGrow: p.n }} />)}
        {other > 0 && <i className="other" style={{ flexGrow: other }} />}
      </div>
      <div className="split-legend">
        {parts.map((p) => <span key={p.k}><i className={p.k} />{p.label} <b className="num">{p.n}</b></span>)}
        {other > 0 && <span><i className="other" />Unreachable or error <b className="num">{other}</b></span>}
      </div>
    </div>
  );
}
