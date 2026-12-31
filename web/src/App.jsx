import React, { useEffect, useState } from 'react';
import { CATEGORIES, clearCache, useData, summarize } from './lib/data.js';
import { BrandMark, Icon } from './ui.jsx';
import { Overview } from './views/Overview.jsx';
import { Category } from './views/Category.jsx';
import { Scan } from './views/Scan.jsx';
import { Rebet } from './views/Rebet.jsx';
import { Method } from './views/Method.jsx';

function parse() {
  const h = (window.location.hash || '').replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'c' && b) return { view: 'category', id: b };
  if (['scan', 'rebet', 'method'].includes(a)) return { view: a };
  return { view: 'overview' };
}
function useRoute() {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => { setR(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

function Lock({ onUnlock }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (busy) return;
    if (!pw) { setErr('Enter the password.'); return; }
    setBusy(true); setErr('');
    try {
      if (!window.ARI || !window.ARI.unlock) throw new Error('client');
      const ok = await window.ARI.unlock(pw);
      if (ok) onUnlock();
      else { setErr('That password is not correct. Try again.'); setPw(''); }
    } catch (ex) {
      setErr(ex && ex.message === 'client' ? 'The data client did not load. Reload the page.' : 'Could not check the password. Try again.');
    } finally { setBusy(false); }
  };
  return (
    <div className="lock">
      <div className="lock-card" role="form" aria-label="Unlock" onKeyDown={(e) => { if (e.key === 'Enter') submit(e); }}>
        <div className="brand" style={{ padding: 0 }}><BrandMark /><span>Agent Readiness Index<small>FuzeBox</small></span></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1>Private preview</h1>
          <p className="muted">Scores and reports on how ready websites are for AI agents. Enter the password to continue.</p>
        </div>
        <div className="field">
          <label htmlFor="pw">Password</label>
          <input id="pw" className="input" type="password" autoComplete="current-password" value={pw}
            onChange={(e) => { setPw(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'pw-err' : undefined} />
          {err && <span id="pw-err" className="err" role="alert">{err}</span>}
        </div>
        <button className="btn primary" type="button" onClick={submit} disabled={busy} style={{ height: 40 }}>{busy ? <span className="spinner" style={{ borderTopColor: 'var(--on-accent)' }} /> : <Icon name="lock" />}Unlock</button>
      </div>
    </div>
  );
}

function NavCount({ id }) {
  const r = useData(`results/${id}`);
  if (r.status !== 'ready') return null;
  const s = summarize(r.data);
  const v = s.avgReadable ?? s.avg;
  return v == null ? null : <span className="num" title="Average score across readable sites">{v}</span>;
}

function Side({ route, open, onClose, dark, setDark }) {
  const on = (cond) => (cond ? 'on' : '');
  return (
    <nav className={'side' + (open ? ' open' : '')} aria-label="Main" onClick={(e) => { if (e.target.tagName === 'A') onClose(); }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="brand"><BrandMark /><span>Agent Readiness Index<small>FuzeBox</small></span></div>
        {open && <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close menu"><Icon name="close" /></button>}
      </div>
      <div className="nav">
        <a href="#/" className={on(route.view === 'overview')}>Overview</a>
        <a href="#/scan" className={on(route.view === 'scan')}>Scan a site</a>
        <div className="nav-label">Categories</div>
        {CATEGORIES.map((c) => (
          <a key={c.id} href={`#/c/${c.id}`} className={on(route.view === 'category' && route.id === c.id)}>{c.title}<NavCount id={c.id} /></a>
        ))}
        <div className="nav-label">Reports</div>
        <a href="#/rebet" className={on(route.view === 'rebet')}>Rebet</a>
        <a href="#/method" className={on(route.view === 'method')}>Methodology</a>
      </div>
      <div className="side-foot">
        <button className="btn ghost sm" style={{ justifyContent: 'flex-start' }} onClick={() => setDark(!dark)}>
          <Icon name={dark ? 'sun' : 'moon'} />{dark ? 'Light theme' : 'Dark theme'}
        </button>
        <span className="small faint">Our own scanner and checks. Scores are not comparable with other vendors' readiness scores.</span>
      </div>
    </nav>
  );
}

export function App() {
  const [unlocked, setUnlocked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(false);
  const route = useRoute();
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { setMenu(false); }, [route.view, route.id]);

  if (!unlocked) return <Lock onUnlock={() => { clearCache(); setUnlocked(true); }} />;

  let page;
  if (route.view === 'category') page = <Category key={route.id} id={route.id} />;
  else if (route.view === 'scan') page = <Scan />;
  else if (route.view === 'rebet') page = <Rebet />;
  else if (route.view === 'method') page = <Method />;
  else page = <Overview />;

  return (
    <div className="shell">
      <Side route={route} open={menu} onClose={() => setMenu(false)} dark={dark} setDark={setDark} />
      <div className="main">
        <div className="topbar">
          <a href="#/" className="brand" style={{ padding: 0, color: 'var(--text)' }}><BrandMark /><span>Agent Readiness Index</span></a>
          <button className="btn ghost icon-btn" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}><Icon name="menu" /></button>
        </div>
        <main className="page">
          {page}
          <footer className="foot">
            <span>Agent Readiness Index · FuzeBox</span>
            <span>Scanner user agent: AgentReadinessIndex/0.1</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
