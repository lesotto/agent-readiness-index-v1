import React, { useEffect, useRef, useState } from 'react';
import { CATEGORIES, getData, siteList, catTitle } from '../lib/data.js';
import { SiteDetail } from './SiteDetail.jsx';
import { Icon, LAYERS } from '../ui.jsx';

const ALL = [...CATEGORIES, { id: 'sweepstakes', title: 'Sweepstakes' }];
const norm = (u) => {
  let s = String(u || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const x = new URL(s); if (!x.hostname.includes('.')) return ''; return x.toString(); } catch { return ''; }
};
const bare = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

async function findSaved(domain) {
  for (const c of ALL) {
    try {
      const r = await getData(`results/${c.id}`);
      const hit = siteList(r).find((s) => s.domain === domain || bare(s.url || '') === domain);
      if (hit) return hit;
    } catch { /* category not ready */ }
  }
  return null;
}

export function Scan() {
  const [url, setUrl] = useState('');
  const [cat, setCat] = useState('news-media');
  const [live, setLive] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | running | done | error | offline
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(null);
  const [err, setErr] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const timer = useRef(null);
  const runId = useRef(0);

  useEffect(() => {
    let on = true;
    Promise.resolve(window.ARI && window.ARI.liveAvailable ? window.ARI.liveAvailable() : false).then((v) => on && setLive(!!v), () => on && setLive(false));
    return () => { on = false; clearInterval(timer.current); };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const u = norm(url);
    if (!u) { setErr('Enter a public web address, for example example.com.'); return; }
    setErr(''); setResult(null); setSaved(null);
    const id = ++runId.current;
    const domain = bare(u);
    if (!live) {
      setPhase('offline');
      const s = await findSaved(domain);
      if (id === runId.current) setSaved(s || false);
      return;
    }
    setPhase('running'); setElapsed(0);
    const t0 = Date.now();
    clearInterval(timer.current);
    timer.current = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 500);
    try {
      const r = await window.ARI.scan(u, cat);
      if (id !== runId.current) return;
      setResult(r); setPhase('done');
    } catch (ex) {
      if (id !== runId.current) return;
      if (ex && ex.offline) { setLive(false); setPhase('offline'); const s = await findSaved(domain); setSaved(s || false); }
      else { setPhase('error'); setErr((ex && ex.message) || 'The scan failed.'); }
    } finally { clearInterval(timer.current); }
  };

  return (
    <>
      <header className="ph">
        <div className="eyebrow">Live scan</div>
        <h1>Scan a site</h1>
        <p className="lede">We fetch up to about 15 public pages, identifying ourselves honestly, and score the site out of 100 for the category you choose.</p>
      </header>

      <div className="card pad scan-form" role="form" aria-label="Scan a site" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') submit(e); }} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) auto', gap: 12, alignItems: 'end' }}>
        <div className="field">
          <label htmlFor="scan-url">Website address</label>
          <input id="scan-url" className="input" inputMode="url" autoComplete="url" placeholder="example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="scan-cat">Category</label>
          <select id="scan-cat" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
            {ALL.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <button className="btn primary" type="button" onClick={submit} disabled={phase === 'running'} style={{ height: 38 }}>{phase === 'running' ? <span className="spinner" style={{ borderTopColor: 'var(--on-accent)' }} /> : <Icon name="search" />}Scan</button>
      </div>
      <style>{'@media (max-width: 640px){ .scan-form{ grid-template-columns: minmax(0,1fr) !important; } }'}</style>
      {err && <p className="err" role="alert" style={{ marginTop: 10 }}>{err}</p>}
      <p className="small faint" style={{ marginTop: 10 }}>
        {live == null ? 'Checking whether live scanning is available…' : live ? 'Live scanning is available.' : 'Live scanning is offline right now. You can still look up any site in our saved results.'}
      </p>

      {phase === 'running' && (
        <div className="card pad" style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }} aria-live="polite">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <b>Scanning {bare(norm(url))}</b>
            <span className="muted num">{elapsed} s</span>
          </div>
          <div className="progress-line"><i /></div>
          <div className="chips">{LAYERS.map((L) => <span key={L.id} className="tag">{L.name}: {L.q}</span>)}</div>
          <span className="small faint">A scan usually takes under a minute. Each request has a 10 second limit.</span>
        </div>
      )}

      {phase === 'done' && result && <div className="card pad" style={{ marginTop: 20 }}><SiteDetail r={result} /></div>}

      {phase === 'offline' && (
        <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="state">
            <b>Live scanning is offline</b>
            <span>{saved === null ? 'Looking for this site in our saved results…' : saved ? `We found a saved result for ${saved.domain} in ${catTitle(saved.category)}.` : 'This site is not in our saved results. Browse the saved category results instead.'}</span>
            <div className="chips" style={{ marginTop: 4 }}>{CATEGORIES.map((c) => <a key={c.id} className="btn sm" href={`#/c/${c.id}`}>{c.title}</a>)}</div>
          </div>
          {saved && <div className="card pad"><SiteDetail r={saved} /></div>}
        </div>
      )}
    </>
  );
}
