import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../lib/data.js';
import { Section, Pending, Evidence, Actions, Limits, Paras, Icon } from '../ui.jsx';
import { usd, num } from '../lib/format.js';
import { sha256Hex, hashEngine } from '../lib/sha256.js';

const AGENTS = [
  { id: 'northwind', name: 'Northwind Answers', kind: 'Answer engine', ua: 'NorthwindAnswers/1.0 (simulated agent; demo only)' },
  { id: 'briefcase', name: 'Briefcase Research', kind: 'Enterprise research agent', ua: 'BriefcaseResearch/2.3 (simulated agent; demo only)' },
  { id: 'concierge', name: 'Concierge Assistant', kind: 'Consumer assistant', ua: 'ConciergeAssistant/0.9 (simulated agent; demo only)' },
];
const HOST = 'news.publisher.example';
const ZERO = '0'.repeat(64);
const rid = (p) => p + '_' + Math.random().toString(36).slice(2, 10);
const iso = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z');

/* ---------- Minimal, safe Markdown renderer (no HTML injection) ---------- */
function inline(text) {
  const out = []; const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/g; let last = 0; let m; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={k++}>{m[1]}</strong>);
    else out.push(<span key={k++} style={{ textDecoration: 'underline' }}>{m[2]}</span>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export function Markdown({ text }) {
  const blocks = String(text || '').split(/\n{2,}/);
  return blocks.map((b, i) => {
    const t = b.trim();
    if (!t) return null;
    const h = t.match(/^(#{1,3})\s+(.*)$/);
    if (h && !t.includes('\n')) return React.createElement('h' + Math.min(3, h[1].length), { key: i }, inline(h[2]));
    if (/^[-*]\s/.test(t)) return <ul key={i}>{t.split('\n').map((l, j) => <li key={j}>{inline(l.replace(/^[-*]\s+/, ''))}</li>)}</ul>;
    if (/^>\s/.test(t)) return <blockquote key={i} style={{ margin: '0 0 10px', paddingLeft: 12, borderLeft: '2px solid var(--border-strong)', color: 'var(--text-2)' }}>{inline(t.replace(/^>\s?/gm, ''))}</blockquote>;
    return <p key={i}>{inline(t.replace(/\n/g, ' '))}</p>;
  });
}

/* ---------- Ledger ---------- */
const receiptBody = (r) => JSON.stringify({ seq: r.seq, ts: r.ts, event: r.event, agent: r.agent, plan: r.plan, article: r.article, amount: r.amount, currency: 'USD', passId: r.passId, prevHash: r.prevHash });

function useLedger() {
  const [rows, setRows] = useState([]);
  const rowsRef = useRef([]);
  const queue = useRef(Promise.resolve());
  const append = (ev) => {
    const p = queue.current.then(async () => {
      const prev = rowsRef.current[rowsRef.current.length - 1];
      const r = { seq: rowsRef.current.length + 1, ts: iso(), currency: 'USD', passId: null, article: null, ...ev, prevHash: prev ? prev.hash : ZERO };
      r.amount = Math.round((Number(r.amount) || 0) * 10000) / 10000;
      r.hash = await sha256Hex(receiptBody(r));
      rowsRef.current = [...rowsRef.current, r];
      setRows(rowsRef.current);
      return r;
    });
    queue.current = p.catch(() => {});
    return p;
  };
  const tamper = () => {
    const list = rowsRef.current;
    const idx = list.map((r, i) => (r.amount > 0 ? i : -1)).filter((i) => i >= 0).pop();
    const i = idx != null ? idx : list.length - 1;
    if (i < 0) return null;
    const copy = list.map((r) => ({ ...r }));
    copy[i].amount = Math.round((copy[i].amount * 0.1) * 10000) / 10000;
    copy[i].tampered = true;
    rowsRef.current = copy; setRows(copy);
    return copy[i].seq;
  };
  const reset = () => { rowsRef.current = []; setRows([]); };
  const verify = async () => {
    const list = rowsRef.current; const bad = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const expectPrev = i === 0 ? ZERO : list[i - 1].hash;
      const h = await sha256Hex(receiptBody(r));
      if (h !== r.hash || r.prevHash !== expectPrev) bad.push(r.seq);
    }
    return { ok: bad.length === 0, bad, count: list.length, at: iso() };
  };
  return { rows, append, tamper, reset, verify };
}

/* ---------- Agent console script ---------- */
function offerBody(article, plans, pubName) {
  const P = Object.fromEntries(plans.map((p) => [p.id, p]));
  const offers = [];
  if (P.discover) offers.push({ plan: 'discover', price: 0, gives: P.discover.includes });
  if (P.read) offers.push({ plan: 'read', price: P.read.price, currency: 'USD', unit: P.read.unit, gives: P.read.includes });
  if (P.subscribe) offers.push({ plan: 'subscribe', price: P.subscribe.price, currency: 'USD', unit: P.subscribe.unit, quota: P.subscribe.quota, overagePerRead: P.subscribe.overage });
  if (P.license) offers.push({ plan: 'license', price: 'negotiated', unit: P.license.unit, note: 'Training use is sold separately, not through this endpoint.' });
  return {
    error: 'payment_required',
    publisher: pubName,
    article: { id: article.id, title: article.title, section: article.section, words: article.words, summary: article.summary },
    offers,
    license: {
      terms: `https://${HOST}/license/agents-v1`,
      allowed: ['Ground an answer in this article', 'Quote up to 50 words with attribution'],
      notAllowed: ['Model training or fine-tuning', 'Keeping the full text longer than 24 hours'],
      attribution: `Required: "${pubName}" and a link to the article`,
    },
    pay: `POST https://${HOST}/passes`,
  };
}

function buildScript({ agent, article, planId, plans, pass, pubName }) {
  const P = Object.fromEntries(plans.map((p) => [p.id, p]));
  const ua = agent.ua;
  const steps = [];
  const getReq = (auth) => `GET /articles/${article.id} HTTP/1.1\nHost: ${HOST}\nAccept: text/markdown\nUser-Agent: ${ua}${auth ? `\nAuthorization: Bearer ${auth}` : ''}`;

  const deliver = (passObj, charge, used) => ({
    from: 'publisher', dir: 'res', code: '200 OK', title: 'Article delivered as Markdown, with a receipt',
    explain: 'The publisher returns clean Markdown with attribution and a receipt identifier that points to the ledger entry below.',
    ledger: { event: 'article_delivered', agent: agent.name, plan: passObj.plan, article: article.id, amount: charge, passId: passObj.passId },
    render: (rec) => `HTTP/1.1 200 OK\nContent-Type: text/markdown; charset=utf-8\nX-License: https://${HOST}/license/agents-v1\nX-Attribution: ${pubName}\nX-Receipt: ${rec.hash.slice(0, 16)}…  (ledger #${rec.seq})${passObj.quota ? `\nX-Meter: ${used} of ${num(passObj.quota)} reads this month` : ''}\n\n${article.bodyMarkdown}`,
    markdown: article.bodyMarkdown,
  });

  if (pass && pass.valid) {
    const used = pass.used + 1;
    const over = pass.quota && used > pass.quota ? (P.subscribe && P.subscribe.overage) || 0 : 0;
    steps.push({ from: 'agent', dir: 'req', title: 'Agent asks for the article with its subscription pass', explain: 'This agent already holds a subscription pass, so there is no payment step. The read is metered against its monthly quota.', text: getReq(pass.passId) });
    steps.push(deliver(pass, over, used));
    return steps;
  }

  steps.push({ from: 'agent', dir: 'req', title: 'Agent asks for the article', explain: 'The agent identifies itself honestly in the User-Agent header and asks for Markdown.', text: getReq() });
  steps.push({
    from: 'publisher', dir: 'res', code: '402 Payment Required', title: 'Publisher answers with an offer and license terms',
    explain: 'Instead of a block or a silent free read, the publisher answers with HTTP status 402 and a machine-readable offer: what each plan costs and what use is allowed.',
    ledger: { event: 'offer_sent', agent: agent.name, plan: null, article: article.id, amount: 0 },
    text: `HTTP/1.1 402 Payment Required\nContent-Type: application/json\nLink: <https://${HOST}/license/agents-v1>; rel="license"\n\n${JSON.stringify(offerBody(article, plans, pubName), null, 2)}`,
  });

  if (planId === 'discover') {
    steps.push({ from: 'agent', dir: 'req', title: 'Agent chooses the free Discover view', explain: 'The agent only needs the headline and summary to point a person to the story.', text: `GET /articles/${article.id}?view=discover HTTP/1.1\nHost: ${HOST}\nAccept: application/json\nUser-Agent: ${ua}` });
    steps.push({
      from: 'publisher', dir: 'res', code: '200 OK', title: 'Publisher returns the free summary and the link',
      explain: 'No charge. The person is sent to the publisher for the full story, which keeps the reader relationship.',
      ledger: { event: 'discover_served', agent: agent.name, plan: 'discover', article: article.id, amount: 0 },
      render: (rec) => `HTTP/1.1 200 OK\nContent-Type: application/json\nX-Receipt: ${rec.hash.slice(0, 16)}…  (ledger #${rec.seq})\n\n${JSON.stringify({ title: article.title, summary: article.summary, url: `https://${HOST}/articles/${article.id}`, attribution: pubName, license: `https://${HOST}/license/agents-v1` }, null, 2)}`,
    });
    return steps;
  }

  const plan = P[planId];
  const passId = rid('pass');
  const isSub = planId === 'subscribe';
  const expires = new Date(Date.now() + (isSub ? 30 * 864e5 : 864e5));
  const passObj = { passId, plan: planId, scope: isSub ? 'all articles' : `article:${article.id}`, uses: isSub ? null : 1, quota: isSub ? plan.quota : null, expiresAt: iso(expires) };
  steps.push({
    from: 'agent', dir: 'req', title: isSub ? 'Agent subscribes' : 'Agent pays for one read',
    explain: isSub ? `The agent accepts the license and buys a monthly subscription at ${usd(plan.price)}.` : `The agent accepts the license and pays ${usd(plan.price)} for this one article.`,
    text: `POST /passes HTTP/1.1\nHost: ${HOST}\nContent-Type: application/json\nUser-Agent: ${ua}\n\n${JSON.stringify({ plan: planId, article: isSub ? undefined : article.id, acceptLicense: 'agents-v1', payment: { method: 'simulated', token: rid('tok_sim') } }, null, 2)}`,
  });
  steps.push({
    from: 'publisher', dir: 'res', code: '201 Created', title: 'Publisher issues a pass',
    explain: isSub ? 'A subscription pass covers every article this month up to the quota. Later reads by this agent skip the payment step.' : 'A single-use pass that unlocks this article for 24 hours.',
    ledger: { event: isSub ? 'subscription_started' : 'read_purchased', agent: agent.name, plan: planId, article: isSub ? null : article.id, amount: plan.price, passId },
    render: (rec) => `HTTP/1.1 201 Created\nContent-Type: application/json\nX-Receipt: ${rec.hash.slice(0, 16)}…  (ledger #${rec.seq})\n\n${JSON.stringify({ ...passObj, charged: { amount: plan.price, currency: 'USD' } }, null, 2)}`,
    issuePass: isSub ? { ...passObj, valid: true, used: 0 } : null,
  });
  steps.push({ from: 'agent', dir: 'req', title: 'Agent asks again, with the pass', explain: 'The same request as step one, now carrying the pass.', text: getReq(passId) });
  steps.push(deliver(passObj, 0, 1));
  return steps;
}

function Step({ s, i }) {
  const isReq = s.dir === 'req';
  const [view, setView] = useState('rendered');
  return (
    <div className="step">
      <div className="step-h">
        <span className="faint num">{i + 1}</span>
        <span className={'http-dir' + (isReq ? ' req' : '')}>{isReq ? 'Request' : 'Response'}</span>
        <span className="who">{s.from === 'agent' ? 'Agent' : 'Publisher'}</span>
        <span className="arrow">{isReq ? '→ publisher' : '→ agent'}</span>
        <span>{s.title}</span>
        {s.code && <span className={'pill code ' + (s.code.startsWith('402') ? 'warn' : 'pass')}>{s.code}</span>}
      </div>
      {s.explain && <p className="expl">{s.explain}</p>}
      {s.markdown && (
        <div style={{ padding: '10px 12px 0' }}>
          <div className="seg">
            <button className={view === 'rendered' ? 'on' : ''} onClick={() => setView('rendered')}>Readable</button>
            <button className={view === 'raw' ? 'on' : ''} onClick={() => setView('raw')}>Raw response</button>
          </div>
        </div>
      )}
      {s.markdown && view === 'rendered' ? (
        <>
          <pre>{s.shown.split('\n\n')[0]}</pre>
          <div className="md-view"><Markdown text={s.markdown} /></div>
        </>
      ) : <pre>{s.shown}</pre>}
    </div>
  );
}

function AgentConsole({ data, plans, ledger }) {
  const articles = (data.demoPublisher && data.demoPublisher.articles) || [];
  const pubName = (data.demoPublisher && data.demoPublisher.name) || 'Demo publisher';
  const [agentId, setAgentId] = useState(AGENTS[0].id);
  const [articleId, setArticleId] = useState(articles[0] && articles[0].id);
  const [planId, setPlanId] = useState('read');
  const [passes, setPasses] = useState({});
  const [script, setScript] = useState(null);
  const [shown, setShown] = useState([]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const agent = AGENTS.find((a) => a.id === agentId);
  const article = articles.find((a) => a.id === articleId) || articles[0];
  const pass = passes[agentId];
  const subscribed = pass && pass.valid;

  const start = () => {
    if (!article) return null;
    const s = buildScript({ agent, article, planId, plans, pass, pubName });
    setScript(s); setShown([]);
    return s;
  };
  const reveal = async (s, idx) => {
    const st = s[idx];
    let text = st.text;
    if (st.ledger) {
      const rec = await ledger.append(st.ledger);
      if (st.render) text = st.render(rec);
    }
    if (st.issuePass) setPasses((p) => ({ ...p, [agentId]: st.issuePass }));
    if (st.ledger && st.ledger.event === 'article_delivered' && subscribed) setPasses((p) => ({ ...p, [agentId]: { ...p[agentId], used: (p[agentId].used || 0) + 1 } }));
    if (st.ledger && st.ledger.event === 'article_delivered' && !subscribed && planId === 'subscribe') setPasses((p) => ({ ...p, [agentId]: { ...p[agentId], used: 1 } }));
    setShown((arr) => [...arr, { ...st, shown: text }]);
  };
  const next = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let s = script;
      if (!s || shown.length >= s.length) { s = start(); if (!s) return; await reveal(s, 0); }
      else await reveal(s, shown.length);
    } finally { setBusy(false); }
  };
  const runAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let s = script; let i = shown.length;
      if (!s || i >= s.length) { s = start(); i = 0; if (!s) return; }
      for (; i < s.length; i++) { await reveal(s, i); await new Promise((r) => setTimeout(r, 220)); }
    } finally { setBusy(false); }
  };
  useEffect(() => { if (shown.length && endRef.current) endRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [shown.length]);
  const changeSel = (fn) => (v) => { fn(v); setScript(null); setShown([]); };
  const done = script && shown.length >= script.length;
  const P = Object.fromEntries(plans.map((p) => [p.id, p]));

  return (
    <div className="card">
      <div className="lab-h"><h3>Agent console</h3><span className="small muted">Pick an agent and an article, then step through the exchange.</span></div>
      <div className="console">
        <div className="console-side">
          <div className="field">
            <span className="label">Simulated AI agent</span>
            <div className="radio-list" role="radiogroup" aria-label="Simulated AI agent">
              {AGENTS.map((a) => (
                <label key={a.id} className={'radio' + (agentId === a.id ? ' on' : '')}>
                  <input type="radio" name="agent" checked={agentId === a.id} onChange={() => changeSel(setAgentId)(a.id)} />
                  <span><span className="t">{a.name}</span><br /><span className="d">{a.kind}{passes[a.id] && passes[a.id].valid ? ' · subscribed' : ''}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="art">Article from {pubName}</label>
            <select id="art" className="select" value={article ? article.id : ''} onChange={(e) => changeSel(setArticleId)(e.target.value)}>
              {articles.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select>
            {article && <span className="small faint">{article.section} · {num(article.words)} words</span>}
          </div>
          <div className="field">
            <span className="label">Plan the agent will choose</span>
            {subscribed ? (
              <div className="small muted">This agent already has a subscription pass. Reads are metered against its quota of {num(pass.quota)}; {num(pass.used)} used.</div>
            ) : (
              <div className="radio-list" role="radiogroup" aria-label="Plan">
                {[['discover', 'Free summary and link'], ['read', P.read ? `${usd(P.read.price)} for this article` : 'Pay per read'], ['subscribe', P.subscribe ? `${usd(P.subscribe.price)} per month` : 'Subscribe']].filter(([id]) => P[id]).map(([id, d]) => (
                  <label key={id} className={'radio' + (planId === id ? ' on' : '')}>
                    <input type="radio" name="plan" checked={planId === id} onChange={() => changeSel(setPlanId)(id)} />
                    <span><span className="t">{P[id].name}</span><br /><span className="d">{d}</span></span>
                  </label>
                ))}
                {P.license && <div className="small faint" style={{ padding: '2px 2px 0' }}>{P.license.name}: {P.license.unit}. Negotiated outside this exchange, so it is not offered here.</div>}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={next} disabled={busy || !article}><Icon name="step" />{!script || done ? 'Start' : 'Next step'}</button>
            <button className="btn" onClick={runAll} disabled={busy || !article}><Icon name="play" />Run all</button>
          </div>
          {subscribed && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setPasses((p) => ({ ...p, [agentId]: { ...p[agentId], valid: false } })); setScript(null); setShown([]); }}>End this agent's subscription</button>}
        </div>
        <div className="console-main" aria-live="polite">
          {!shown.length ? (
            <div className="state" style={{ borderStyle: 'dashed' }}>
              <b>No exchange yet</b>
              <span>Press Start to send the first request. Each request and response appears here as a readable panel, and every billable or logged event is written to the ledger.</span>
            </div>
          ) : (
            <div className="steps">
              {shown.map((s, i) => <Step key={i} s={s} i={i} />)}
              {script && !done && <div className="small faint">Step {shown.length} of {script.length}. Press Next step to continue.</div>}
              {done && <div className="small muted">Exchange complete. Pick another article or agent, or press Start to run it again.</div>}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Ledger({ ledger }) {
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const rows = ledger.rows;
  const byAgent = {}; const byPlan = {};
  for (const r of rows) {
    if (!r.amount) continue;
    byAgent[r.agent] = (byAgent[r.agent] || 0) + r.amount;
    byPlan[r.plan || 'none'] = (byPlan[r.plan || 'none'] || 0) + r.amount;
  }
  const total = rows.reduce((a, r) => a + (r.amount || 0), 0);
  const verify = async () => { setChecking(true); try { setResult(await ledger.verify()); } finally { setChecking(false); } };
  useEffect(() => { setResult(null); }, [rows.length]);
  const bad = new Set(result && !result.ok ? result.bad : []);
  return (
    <div className="card">
      <div className="lab-h">
        <h3>Ledger</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sm primary" onClick={verify} disabled={checking || !rows.length}><Icon name="check" />Verify chain</button>
          <button className="btn sm" onClick={() => { ledger.tamper(); setResult(null); }} disabled={!rows.length}>Alter one receipt</button>
          <button className="btn sm ghost" onClick={() => { ledger.reset(); setResult(null); }} disabled={!rows.length}><Icon name="reset" />Clear</button>
        </div>
      </div>
      <div className="lab-b" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="small muted">Each receipt stores the SHA-256 hash of the previous receipt, so changing any past entry breaks every link after it. Hashing runs in this browser ({hashEngine === 'pending' ? 'WebCrypto when available' : hashEngine}). Use "Alter one receipt" to see verification catch a change.</p>
        {result && (
          <div className={'pill ' + (result.ok ? 'pass' : 'fail')} role="status" style={{ height: 'auto', padding: '6px 10px', alignSelf: 'flex-start', whiteSpace: 'normal' }}>
            {result.ok ? `Chain verified: ${result.count} receipts, every hash and link matches.` : `Chain broken at receipt ${result.bad.join(', ')}. The stored hash no longer matches its contents, or a link is wrong.`}
          </div>
        )}
        <div className="grid g3">
          <div className="tile card"><div className="l">Revenue in this session</div><div className="v">{usd(total)}</div></div>
          <div className="card pad">
            <h4 style={{ marginBottom: 8 }}>By agent</h4>
            {Object.keys(byAgent).length ? Object.entries(byAgent).map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}><span>{k}</span><span className="num">{usd(v)}</span></div>) : <span className="small faint">No revenue yet</span>}
          </div>
          <div className="card pad">
            <h4 style={{ marginBottom: 8 }}>By plan</h4>
            {Object.keys(byPlan).length ? Object.entries(byPlan).map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}><span>{k}</span><span className="num">{usd(v)}</span></div>) : <span className="small faint">No revenue yet</span>}
          </div>
        </div>
        {rows.length ? (
          <div className="tablewrap">
            <table className="t ledger-table">
              <thead><tr><th className="n">#</th><th>Time (UTC)</th><th>Event</th><th>Agent</th><th>Plan</th><th>Article</th><th className="n">Amount</th><th>Previous hash</th><th>Hash</th></tr></thead>
              <tbody>
                {[...rows].reverse().map((r) => (
                  <tr key={r.seq} className={bad.has(r.seq) ? 'bad' : ''}>
                    <td className="n num">{r.seq}</td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{r.ts.slice(11, 19)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.event.replace(/_/g, ' ')}{r.tampered ? <span className="pill fail" style={{ marginLeft: 6 }}>altered</span> : null}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.agent}</td>
                    <td>{r.plan || '—'}</td>
                    <td>{r.article || '—'}</td>
                    <td className="n num">{usd(r.amount)}</td>
                    <td className="hash" title={r.prevHash}>{r.prevHash.slice(0, 10)}…</td>
                    <td className="hash" title={r.hash}>{r.hash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="small faint">The ledger is empty. Run an exchange in the agent console.</div>}
      </div>
    </div>
  );
}

function RevenueSim({ sim, plans }) {
  const inputs = (sim && sim.inputs) || [];
  const [vals, setVals] = useState(() => Object.fromEntries(inputs.map((i) => [i.id, i.default])));
  const P = Object.fromEntries(plans.map((p) => [p.id, p]));
  const v = (id) => Number(vals[id] ?? 0);
  const readPrice = P.read ? Number(P.read.price) || 0 : 0;
  const minMonthly = P.read ? Number(P.read.minimumMonthly) || 0 : 0;
  const subPrice = P.subscribe ? Number(P.subscribe.price) || 0 : 0;
  const quota = P.subscribe ? Number(P.subscribe.quota) || 0 : 0;
  const overage = P.subscribe ? Number(P.subscribe.overage) || 0 : 0;
  const has = (id) => inputs.some((i) => i.id === id);

  const paidReads = v('monthlyAgentReads') * (v('paidShare') / 100);
  const metered = paidReads * readPrice;
  const minimum = has('meteredAgents') ? v('meteredAgents') * minMonthly : 0;
  const noReadAgents = has('meteredAgents') && v('meteredAgents') === 0;
  const readRev = noReadAgents ? 0 : Math.max(metered, minimum);
  const minBinds = !noReadAgents && minimum > metered;
  const subRev = v('subscribedAgents') * subPrice;
  const overReads = Math.max(0, v('readsPerSubscriber') - quota);
  const overRev = v('subscribedAgents') * overReads * overage;
  const licRev = v('trainingLicenseAnnual') / 12;
  const total = readRev + subRev + overRev + licRev;

  const fmt = (i) => {
    const u = String(i.unit || '');
    if (/^USD/i.test(u)) return usd(v(i.id), 0) + (u.length > 3 ? ' ' + u.slice(4) : '');
    if (u === '%' || /^percent/i.test(u)) return v(i.id) + '%';
    return num(v(i.id)) + (u ? ' ' + u : '');
  };

  return (
    <div className="card">
      <div className="lab-h"><h3>Revenue simulation</h3><span className="pill warn">{(sim && sim.label) || 'Simulation, not a forecast'}</span></div>
      <div className="lab-b grid g2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {inputs.map((i) => (
            <div className="slider" key={i.id}>
              <label htmlFor={'sim-' + i.id} className="small">{i.label}</label>
              <span className="val">{fmt(i)}</span>
              <input id={'sim-' + i.id} type="range" min={i.min} max={i.max} step={i.step || Math.max(1, Math.round((i.max - i.min) / 200))} value={v(i.id)} onChange={(e) => setVals((s) => ({ ...s, [i.id]: Number(e.target.value) }))} />
            </div>
          ))}
          <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setVals(Object.fromEntries(inputs.map((i) => [i.id, i.default])))}><Icon name="reset" />Reset inputs</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="math">
            <div>
              <span>Metered reads<br /><span className="w">{num(Math.round(v('monthlyAgentReads')))} reads × {v('paidShare')}% paid × {usd(readPrice, 3)} per read</span></span>
              <span className="r">{usd(metered, 0)}{!minBinds && !noReadAgents && has('meteredAgents') ? <><br /><span className="w">applies</span></> : null}</span>
            </div>
            {has('meteredAgents') && (
              <div>
                <span>Monthly minimum for Read plan agents<br /><span className="w">{num(v('meteredAgents'))} agents × {usd(minMonthly, 0)} minimum each</span></span>
                <span className="r">{usd(minimum, 0)}{minBinds ? <><br /><span className="w">applies</span></> : null}</span>
              </div>
            )}
            {has('meteredAgents') && (
              <div>
                <span>Read revenue<br /><span className="w">{noReadAgents ? 'zero, because no agents are on the Read plan' : <>the larger of the two lines above; the {minBinds ? 'monthly minimum' : 'metered amount'} is binding</>}</span></span>
                <span className="r">{usd(readRev, 0)}</span>
              </div>
            )}
            <div>
              <span>Agent subscriptions<br /><span className="w">{num(v('subscribedAgents'))} agents × {usd(subPrice, 0)} per month</span></span>
              <span className="r">{usd(subRev, 0)}</span>
            </div>
            <div>
              <span>Subscription overage<br /><span className="w">{num(v('subscribedAgents'))} agents × {num(overReads)} reads over the {num(quota)} quota × {usd(overage, 3)}</span></span>
              <span className="r">{usd(overRev, 0)}</span>
            </div>
            <div>
              <span>Training license<br /><span className="w">{usd(v('trainingLicenseAnnual'), 0)} per year ÷ 12</span></span>
              <span className="r">{usd(licRev, 0)}</span>
            </div>
            <div>
              <span>Simulated revenue per month<br /><span className="w">{usd(total * 12, 0)} per year at this rate</span></span>
              <span className="r">{usd(total, 0)}</span>
            </div>
          </div>
          <p className="small muted">Prices come from the publisher plans above; edit them there and this updates.</p>
          {sim && sim.formulaText && <p className="small">{sim.formulaText}</p>}
          {sim && sim.notes && sim.notes.length > 0 && <ul className="limits small">{sim.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        </div>
      </div>
    </div>
  );
}

function PlansEditor({ plans, setPlans }) {
  return (
    <div className="card">
      <div className="lab-h"><h3>Publisher side: plans</h3><span className="small muted">Edit a price. The console, offer and simulation use it at once.</span></div>
      <div className="lab-b plans">
        {plans.map((p, idx) => {
          const editable = p.id !== 'discover' && p.id !== 'license';
          return (
            <div className="plan" key={p.id}>
              <b>{p.name}</b>
              <div className="price">
                {editable ? (
                  <>
                    <span className="muted">$</span>
                    <input className="input sm" type="number" min="0" step={p.price < 1 ? 0.005 : 10} value={p.price}
                      aria-label={`${p.name} price in US dollars`}
                      onChange={(e) => { const val = Math.max(0, Number(e.target.value) || 0); setPlans((ps) => ps.map((x, j) => (j === idx ? { ...x, price: val } : x))); }} />
                  </>
                ) : <span className="num" style={{ fontSize: 18, fontWeight: 600 }}>{p.id === 'discover' ? 'Free' : 'Negotiated'}</span>}
              </div>
              <span className="small muted">{p.unit}</span>
              {p.includes && <span className="small">{p.includes}</span>}
              {p.quota ? <span className="small faint">Quota {num(p.quota)} reads, then {usd(p.overage, 3)} each</span> : null}
              {p.minimumMonthly ? <span className="small faint">Minimum {usd(p.minimumMonthly, 0)} per agent per month</span> : null}
              {p.meter && p.meter !== 'none' && <span className="small faint">Meter: {p.meter}</span>}
              {p.rights && <span className="small"><span className="faint">Rights: </span>{p.rights}</span>}
              {p.basis && <details className="small muted"><summary style={{ cursor: 'pointer', color: 'var(--text-2)' }}>Why this price</summary><p style={{ marginTop: 6 }}>{p.basis}</p></details>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GetPaid() {
  const st = useData('news/getting-paid');
  const meth = useData('methodology');
  const d = st.data;
  const [plans, setPlans] = useState(null);
  useEffect(() => { if (d && d.plans) setPlans(d.plans.map((p) => ({ ...p }))); }, [d]);
  const ledger = useLedger();
  const labels = useMemo(() => Object.fromEntries(((meth.data && meth.data.checks) || []).map((c) => [c.id, c.label])), [meth.data]);

  if (st.status !== 'ready') return <Section title="Get paid by agents"><Pending what="The getting-paid section" status={st.status} /></Section>;

  return (
    <>
      <Section title={d.title || 'Get paid by agents'} note={d.headline}>
        {d.stack && d.stack.length > 0 && (
          <div className="stack">
            {d.stack.map((s, i) => (
              <div key={s.layer}>
                <span className="n">{String(i + 1).padStart(2, '0')}</span>
                <h3>{s.layer}</h3>
                <p>{s.what}</p>
                {s.publisherAction && <p className="act"><b style={{ fontWeight: 600 }}>Publisher action.</b> {s.publisherAction}</p>}
                {s.checkIds && s.checkIds.length > 0 && <div className="chips" style={{ marginTop: 'auto', paddingTop: 6 }}>{s.checkIds.map((c) => <span className="tag" key={c} title={c}>{labels[c] || c}</span>)}</div>}
              </div>
            ))}
          </div>
        )}
      </Section>

      {d.pricingDoctrine && d.pricingDoctrine.length > 0 && (
        <Section title="Pricing doctrine" note="Price each use by what can be observed about it.">
          <div className="tablewrap">
            <table className="t">
              <thead><tr><th>Use</th><th>How to charge</th><th>Why</th><th>Example</th></tr></thead>
              <tbody>{d.pricingDoctrine.map((p, i) => (
                <tr key={i}><td className="wrap"><b style={{ fontWeight: 550 }}>{p.use}</b></td><td className="wrap">{p.mode}</td><td className="wrap muted">{p.why}</td><td className="wrap muted">{p.example}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </Section>
      )}

      {d.market && d.market.length > 0 && <Section title="Outside evidence on agent licensing"><Evidence items={d.market} /></Section>}

      <Section title="Agent subscription interface" note={`A working demo that runs entirely in this browser against ${(d.demoPublisher && d.demoPublisher.name) || 'a fictional publisher'}. No real agent, payment or publisher is involved.`}>
        <div className="sim-banner" role="note"><Icon name="lock" />Simulation. Agents, articles, payments and passes are fictional. Nothing leaves this page.</div>
        <div className="lab" style={{ marginTop: 14 }}>
          {plans && <PlansEditor plans={plans} setPlans={setPlans} />}
          {plans && <AgentConsole data={d} plans={plans} ledger={ledger} />}
          <Ledger ledger={ledger} />
          {plans && d.simulation && <RevenueSim sim={d.simulation} plans={plans} />}
        </div>
      </Section>

      {d.origin && d.origin.length > 0 && (
        <Section title={d.originTitle || 'Where this method comes from'}>
          <div className="findings">
            {d.origin.map((x, i) => (
              <div className="finding" key={i}><span className="i">{String(i + 1).padStart(2, '0')}</span><h3>{x.title}</h3><p>{x.body}</p></div>
            ))}
          </div>
        </Section>
      )}
      {d.actions && d.actions.length > 0 && <Section title="What a publisher should do, in order"><Actions items={d.actions} /></Section>}
      {d.limits && d.limits.length > 0 && <Section title="Limits of the getting-paid model"><Limits items={d.limits} /></Section>}
    </>
  );
}
