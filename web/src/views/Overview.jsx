import React from 'react';
import { CATEGORIES, useData, summarize } from '../lib/data.js';
import { Icon, Bar, ReadSplit } from '../ui.jsx';

function CatCard({ c }) {
  const res = useData(`results/${c.id}`);
  const rep = useData(`reports/${c.id}`);
  const s = res.status === 'ready' ? summarize(res.data) : null;
  return (
    <a className="card cat-card" href={`#/c/${c.id}`}>
      <div className="top">
        <h3>{c.title}</h3>
        <Icon name="arrow" />
      </div>
      {res.status === 'loading' ? (
        <div className="skel" style={{ height: 96 }} />
      ) : !s ? (
        <div className="muted small">Scan in progress. Results will appear here when they are ready.</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="big">{s.avgReadable ?? s.avg ?? '—'}<small>average across readable sites</small></div>
            <Bar pct={s.avgReadable ?? s.avg} thin label={`Average ${s.avgReadable ?? s.avg} of 100 across readable sites`} />
            {s.avg != null && s.avgReadable != null && s.avg !== s.avgReadable && (
              <div className="small muted num">{s.avg} across all scored sites, including partial scores</div>
            )}
          </div>
          <dl className="kv">
            <dt>Readable</dt><dd className="num">{s.readable} of {s.total}</dd>
            <dt>{s.rankedReadable ? 'Best readable' : 'Best'}</dt><dd>{s.best ? `${s.best.name || s.best.domain} · ${s.best.score}` : '—'}</dd>
            <dt>{s.rankedReadable ? 'Lowest readable' : 'Worst'}</dt><dd>{s.worst ? `${s.worst.name || s.worst.domain} · ${s.worst.score}` : '—'}</dd>
            <dt>Block or challenge AI agents</dt><dd className="num">{s.guardedShare == null ? '—' : `${s.guardedShare}%`}</dd>
          </dl>
          <ReadSplit s={s} compact />
        </>
      )}
      {rep.status === 'ready' && rep.data.headline && <p className="head">{rep.data.headline}</p>}
    </a>
  );
}

function RebetCard() {
  const rep = useData('reports/rebet');
  const d = rep.data;
  return (
    <a className="card cat-card" href="#/rebet">
      <div className="top"><h3>Rebet report</h3><Icon name="arrow" /></div>
      {rep.status === 'loading' ? <div className="skel" style={{ height: 96 }} /> : !d ? (
        <div className="muted small">Research in progress. The report will appear here when it is ready.</div>
      ) : (
        <>
          {d.tiles && d.tiles[0] && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><div className="big" style={{ fontSize: 28 }}>{d.tiles[0].value}</div><span className="small muted">{d.tiles[0].label}</span></div>}
          <p className="head">{d.headline}</p>
        </>
      )}
      <span className="small faint">Sweepstakes sports and casino app, across the United States, Canada and Mexico</span>
    </a>
  );
}

export function Overview() {
  return (
    <>
      <header className="ph">
        <div className="eyebrow">FuzeBox · Agent Readiness Index</div>
        <h1>Can AI agents find, read, act on and pay your site?</h1>
        <p className="lede">Our own scanner reads the public pages of each site, identifying itself honestly, and scores it out of 100 across four layers: Discover, Read, Act and Pay.</p>
      </header>
      <div className="grid g3">
        {CATEGORIES.map((c) => <CatCard key={c.id} c={c} />)}
        <RebetCard />
      </div>
      <div className="card pad" style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h3>Scan a site</h3>
          <p className="muted small" style={{ marginTop: 4 }}>Enter any public address and a category to get a score, the top blockers and every check.</p>
        </div>
        <a className="btn primary" href="#/scan">Scan a site<Icon name="arrow" /></a>
      </div>
    </>
  );
}
