import React, { useState } from 'react';
import { useData, summarize, CATEGORIES } from '../lib/data.js';
import { Section, Pending, Tiles, Evidence, Actions, Limits, Paras, Icon, ReadSplit } from '../ui.jsx';
import { Leaderboard } from './Leaderboard.jsx';
import { GetPaid } from './GetPaid.jsx';
import { date } from '../lib/format.js';

function jump(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function Downloads() {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (!window.ARI || typeof window.ARI.file !== 'function') return null;
  const get = async (name, label) => {
    setBusy(name); setErr('');
    try {
      const { blob, filename } = await window.ARI.file(name);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename || name; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      setErr(`${label} is not available yet.`);
    } finally { setBusy(''); }
  };
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <button className="btn" onClick={() => get('cpg-brief.docx', 'The brief')} disabled={!!busy}>
        {busy === 'cpg-brief.docx' ? <span className="spinner" /> : <Icon name="download" />}Brief (Word)
      </button>
      <button className="btn" onClick={() => get('cpg-data-pack.xlsx', 'The data pack')} disabled={!!busy}>
        {busy === 'cpg-data-pack.xlsx' ? <span className="spinner" /> : <Icon name="download" />}Data pack (Excel)
      </button>
      {err && <span className="err" role="alert">{err}</span>}
    </div>
  );
}

export function Category({ id }) {
  const cat = CATEGORIES.find((c) => c.id === id);
  const rep = useData(`reports/${id}`);
  const res = useData(`results/${id}`);
  const r = rep.data;
  const sum = res.status === 'ready' ? summarize(res.data) : null;
  if (!cat) return <div className="state"><b>Unknown category</b><span>Pick a category from the menu.</span></div>;
  const isNews = id === 'news-media';

  const fallbackTiles = sum ? [
    { value: String(sum.readable), label: `sites readable, of ${sum.total}` },
    { value: sum.avgReadable == null ? '—' : String(sum.avgReadable), label: 'average score out of 100 across readable sites' },
    { value: sum.guardedShare == null ? '—' : sum.guardedShare + '%', label: 'share of sites that block or challenge AI agents' },
  ] : null;

  return (
    <>
      <header className="ph">
        <div className="eyebrow">
          <span>Category report</span>
          {r && r.asOf && <span>· As of {date(r.asOf)}</span>}
          {res.data && res.data.scannerVersion && <span>· Scanner {res.data.scannerVersion}</span>}
        </div>
        <div className="ph-row">
          <h1>{(r && r.title && r.title !== id ? r.title : null) || cat.long || cat.title}</h1>
          {id === 'cpg' && <Downloads />}
        </div>
        {r && r.headline && <p className="lede">{r.headline}</p>}
        {sum && (
          <div className="cat-summary">
            <div className="nums">
              <span><b>{sum.readable} of {sum.total}</b>readable</span>
              {sum.avgReadable != null && <span><b>{sum.avgReadable}</b>average across readable sites</span>}
              {sum.avg != null && sum.avg !== sum.avgReadable && <span><b style={{ fontSize: 16, fontWeight: 550 }}>{sum.avg}</b>all scored sites</span>}
            </div>
            <ReadSplit s={sum} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
          <button className="btn sm" onClick={() => jump('report')}>Report</button>
          <button className="btn sm" onClick={() => jump('leaderboard')}>Leaderboard</button>
          {isNews && <button className="btn sm" onClick={() => jump('get-paid')}>Get paid by agents</button>}
        </div>
      </header>

      <div id="report">
        {rep.status === 'ready' ? <Tiles tiles={r.tiles} /> : fallbackTiles ? <Tiles tiles={fallbackTiles} /> : <Pending what="The summary" status={rep.status === 'loading' || res.status === 'loading' ? 'loading' : 'missing'} />}

        {rep.status !== 'ready' && rep.status !== 'loading' && (
          <div style={{ marginTop: 16 }}><Pending what="The written report for this category" status={rep.status} compact /></div>
        )}

        {r && (
          <>
            {r.whatReadyMeans && (
              <Section title="What ready means here">
                <div className="callout"><Paras text={r.whatReadyMeans} /></div>
              </Section>
            )}
            {r.findings && r.findings.length > 0 && (
              <Section title="Findings" note="From our own scans of public pages.">
                <div className="findings">
                  {r.findings.map((f, i) => (
                    <div className="finding" key={i}>
                      <span className="i">{String(i + 1).padStart(2, '0')}</span>
                      <h3>{f.title}</h3>
                      <p>{f.body}</p>
                      {f.sites && f.sites.length > 0 && <div className="chips">{f.sites.map((s) => <span className="tag" key={s}>{s}</span>)}</div>}
                    </div>
                  ))}
                </div>
              </Section>
            )}
            {r.market && r.market.length > 0 && (
              <Section title="Outside evidence" note="Each claim is labeled: measured, disclosed by a company, survey, or forecast.">
                <Evidence items={r.market} />
              </Section>
            )}
            {r.moneyPath && (
              <Section title="The money path">
                <div className="card pad"><Paras text={r.moneyPath} /></div>
              </Section>
            )}
            {r.actions && r.actions.length > 0 && <Section title="What to do, in order"><Actions items={r.actions} /></Section>}
          </>
        )}
      </div>

      <div id="leaderboard">
        <Section title="Leaderboard" note={sum ? `${sum.total} sites. Scores are out of 100 across four layers. Sites we could not scan have no score and are not ranked.` : null}>
          {res.status === 'ready' ? <Leaderboard results={res.data} category={id} /> : <Pending what="The scan for this category" status={res.status} />}
        </Section>
      </div>

      {isNews && <div id="get-paid"><GetPaid /></div>}

      {r && r.limits && r.limits.length > 0 && <Section title="Limits of this report"><Limits items={r.limits} /></Section>}
    </>
  );
}
