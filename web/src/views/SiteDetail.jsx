import React, { useEffect, useRef } from 'react';
import { LAYERS, Bar, Grade, StatusPill, StancePill, ResultStatus, Icon } from '../ui.jsx';
import { dateTime, num } from '../lib/format.js';
import { catTitle, isSecondRead, refusalLabel } from '../lib/data.js';

const yes = (v) => (v === true ? 'Yes' : v === false ? 'No' : '—');

export function Signals({ s = {}, category, secondRead }) {
  const items = [
    ['AI agent stance', <StancePill s={s.aiAgents} />],
    ['llms.txt file', yes(s.llmsTxt)],
    ['Markdown pages', yes(s.markdown)],
    ['Structured data types', s.structuredData && s.structuredData.length ? s.structuredData.join(', ') : 'None found'],
    ['Model Context Protocol (MCP)', s.mcp ? { none: 'None', declared: 'Declared', live: 'Live' }[s.mcp] || s.mcp : '—'],
    ['Pay or licensing signals', s.payProtocols && s.payProtocols.length ? s.payProtocols.join(', ') : 'None found'],
  ];
  if (category === 'news-media' || s.paywall) items.push(['Paywall', s.paywall ? s.paywall[0].toUpperCase() + s.paywall.slice(1) : '—']);
  if (secondRead) items.push(['Words readable without JavaScript', <span className="faint">Not tested on second read</span>]);
  else if (typeof s.staticTextWords === 'number') items.push(['Words readable without JavaScript', num(s.staticTextWords)]);
  else if (typeof s.serverRenderedTextPct === 'number') items.push(['Text readable without JavaScript', s.serverRenderedTextPct + '%']);
  const named = s.blockedAgents || [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="signals">
        {items.map(([k, v]) => <div key={k}><span className="k">{k}</span><span className="v2">{v}</span></div>)}
      </div>
      <div className="small">
        <span className="faint">Agents named in a robots.txt Disallow rule: </span>
        {named.length ? <span className="chips" style={{ display: 'inline-flex', marginTop: 4 }}>{named.map((a) => <span className="tag" key={a}>{a}</span>)}</span> : 'none'}
      </div>
    </div>
  );
}

export function SiteDetail({ r }) {
  if (!r) return null;
  const complete = r.status === 'complete';
  const scored = typeof r.score === 'number';
  const ref = r.refusal || {};
  const knownVendor = (v) => v && String(v).toLowerCase() !== 'unknown';
  const placeholder = r.status === 'blocked' && (ref.httpStatus === 200 || !knownVendor(ref.vendor)) && !!(ref.reason || (r.errors && r.errors[0]));
  const ownRef = (r.ownScan && r.ownScan.refusal) || {};
  const checks = r.checks || [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <div className="sd-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <h2 style={{ fontSize: 20 }}>{r.name || r.domain}</h2>
          <div className="muted small" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <a href={r.url || `https://${r.domain}/`} target="_blank" rel="noopener noreferrer">{r.domain}</a>
            {r.segment && <span>· {r.segment}</span>}
            {r.category && <span>· {catTitle(r.category)}</span>}
          </div>
          {r.owner && <div className="faint small">Owner: {r.owner}</div>}
          <div className="faint small">Scanned {dateTime(r.scannedAt)}{r.scannerVersion ? ` · scanner ${r.scannerVersion}` : ''}</div>
        </div>
        {scored ? (
          <div className="sd-score">
            {r.status === 'blocked' && <span className="pill fail">Partial score</span>}
            <div className="v">{r.score}<small> / 100</small></div>
            <Grade g={r.grade} big />
          </div>
        ) : <ResultStatus s={r.status} />}
      </div>

      {r.status === 'blocked' && (
        <div className="state">
          <b>{placeholder ? 'Could not be read' : refusalLabel(r)}</b>
          {placeholder ? <span>{ref.reason || r.errors[0]}</span> : <span>
            This site refused our honest, self-identified request{ref.httpStatus ? ` with HTTP ${ref.httpStatus}` : ''}{knownVendor(ref.vendor) ? ` from ${ref.vendor}` : ''}{ref.where ? ` at ${ref.where}` : ''}{r.secondRead && r.secondRead.status === 'refused' ? `, and a second read through a commercial AI assistant's page-fetching service was refused too${r.secondRead.httpStatus ? ` (HTTP ${r.secondRead.httpStatus})` : ''}` : r.secondRead && r.secondRead.status === 'unavailable' ? ', and a second read was not available' : ''}, so the score is partial and counts only what we could reach.
          </span>}
          {!placeholder && r.errors && r.errors.length > 0 && <span className="mono">{r.errors.join(' · ')}</span>}
        </div>
      )}

      {isSecondRead(r) && (
        <div className="state">
          <b>Second read</b>
          {r.note && <span>{r.note}</span>}
          {r.ownScan && (
            <span>
              Our own scanner: {r.ownScan.status === 'blocked' ? 'refused' : r.ownScan.status || 'no result'}
              {r.ownScan.refusal && r.ownScan.refusal.httpStatus ? ` with HTTP ${r.ownScan.refusal.httpStatus}` : ''}
              {knownVendor(ownRef.vendor) ? ` from ${ownRef.vendor}` : ''}
              {r.ownScan.refusal && r.ownScan.refusal.where ? ` at the ${r.ownScan.refusal.where}` : ''}
              {typeof r.ownScan.score === 'number' ? `, partial score ${r.ownScan.score}` : ''}.
            </span>
          )}
        </div>
      )}

      {!complete && r.status !== 'blocked' && (
        <div className="state">
          <b>{r.status === 'unreachable' ? 'The site could not be reached' : 'The scan did not complete'}</b>
          <span>No score is given. Sites without a score are left out of averages.</span>
          {r.errors && r.errors.length > 0 && <span className="mono">{r.errors.join(' · ')}</span>}
        </div>
      )}

      {r.layers && scored && (
        <div>
          <h4 style={{ marginBottom: 14 }}>Layers</h4>
          <div className="layerbars">
            {LAYERS.map((L) => {
              const l = r.layers[L.id];
              if (!l) return null;
              return (
                <div className="layerbar" key={L.id}>
                  <span>{L.name}</span>
                  <Bar pct={l.pct} label={`${L.name} ${l.pct} percent`} />
                  <span className="r">{l.pct}% <span className="faint">· {l.points}/{l.max}</span></span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {r.status === 'blocked' && (
        <div>
          <h4 style={{ marginBottom: 12 }}>Top blockers</h4>
          <p className="small muted">Fixes are not listed because we could not read the site's pages.</p>
        </div>
      )}

      {r.status !== 'blocked' && r.blockers && r.blockers.length > 0 && (
        <div>
          <h4 style={{ marginBottom: 12 }}>Top blockers</h4>
          <div className="blockers">
            {r.blockers.slice(0, 3).map((b, i) => (
              <div className="blocker" key={b.id || i}>
                <b>{i + 1}. {b.label}</b>
                <span className="pill fail num">−{b.lost} pts</span>
                {b.fix && <p>{b.fix}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {r.signals && (
        <div>
          <h4 style={{ marginBottom: 12 }}>Signals we observed</h4>
          <Signals s={r.signals} category={r.category} secondRead={isSecondRead(r)} />
        </div>
      )}

      {checks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h4>Every check</h4>
          {LAYERS.map((L) => {
            const cs = checks.filter((c) => c.layer === L.id);
            if (!cs.length) return null;
            const l = r.layers && r.layers[L.id];
            return (
              <div className="checks" key={L.id}>
                <div className="checks-h">
                  <div><b>{L.name}</b> <span className="faint small">· {L.q}</span></div>
                  {l && <span className="small muted num">{l.points}/{l.max}</span>}
                </div>
                {cs.map((c) => { const nt = c.status === 'na' && isSecondRead(r); return (
                  <div className="check" key={c.id}>
                    <StatusPill s={c.status} label={nt ? 'Not tested on second read' : undefined} />
                    <span className="lbl">{c.label}{c.categorySpecific ? <span className="tag" style={{ marginLeft: 8 }}>category</span> : null}</span>
                    <span className="pts">{nt ? <span className="faint">—</span> : `${c.points}/${c.max}`}</span>
                    {c.evidence && <span className="ev2">{c.evidence}</span>}
                    {c.fix && c.status !== 'pass' && c.status !== 'na' && <span className="fix"><b>Fix</b> {c.fix}</span>}
                  </div>
                ); })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Drawer({ open, onClose, title, children }) {
  const ref = useRef(null);
  const prev = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    prev.current = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => ref.current && ref.current.focus(), 0);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      document.body.style.overflow = '';
      if (prev.current && prev.current.focus) prev.current.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="drawer-back" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <span className="small muted">{title}</span>
          <button ref={ref} className="btn ghost icon-btn" onClick={onClose} aria-label="Close detail"><Icon name="close" /></button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}
