import React from 'react';
import { useData, CATEGORIES } from '../lib/data.js';
import { Section, Pending, LAYERS, Limits, Src } from '../ui.jsx';

const COLS = [{ id: 'default', title: 'Default' }, ...CATEGORIES.map((c) => ({ id: c.id, title: c.short })), { id: 'sweepstakes', title: 'Sweepstakes' }];

export function Method() {
  const m = useData('methodology');
  const d = m.data;
  const cols = d ? COLS.filter((c) => d.weights && d.weights[c.id]) : [];
  return (
    <>
      <header className="ph">
        <div className="eyebrow">Methodology{d && d.scannerVersion ? ` · Scanner ${d.scannerVersion}` : ''}</div>
        <h1>How the score is built</h1>
        <p className="lede">Every site is scored out of 100 across four layers. Each layer is a set of checks against public pages. Weights differ by category because a news site gets paid differently from a car dealer.</p>
      </header>

      <Section title="Honesty rules">
        <div className="card pad">
          <ol className="actions">
            <li><span>We identify ourselves on every request with the user agent <span className="mono">AgentReadinessIndex/0.1 (+https://fuzebox.ai; site readiness check)</span>.</span></li>
            <li><span>We read public pages only. We never log in, submit forms, add to cart or pay.</span></li>
            <li><span>We do not impersonate other companies' agents such as GPTBot, ClaudeBot or PerplexityBot. AI agent blocking is judged from robots.txt rules and from what our own honest request receives.</span></li>
            <li><span>We keep load low: about 15 requests per site at most, no more than 2 at a time, 10 seconds timeout each.</span></li>
            <li><span>Our scores are our own. They are not comparable with Forter's or Ora's readiness scores, which use different checks and weights.</span></li>
          </ol>
        </div>
      </Section>

      <Section title="Two reads">
        <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p>Some sites refuse our scanner even though it identifies itself honestly. For those sites we try a second read: we fetch the same public pages through a commercial AI assistant's page-fetching service, then score them offline with the same checks.</p>
          <ol className="actions">
            <li><span><b>Our scanner.</b> The site let our scanner read it. Every check is tested.</span></li>
            <li><span><b>Second read only.</b> Our scanner was turned away, but the second read got through. These rows carry a "Second read" tag. A few checks cannot be tested this way, such as response headers, response timing, text readable without JavaScript and the Model Context Protocol (MCP) tool-server handshake. Those checks show "Not tested on second read" and are left out of that site's possible points.</span></li>
            <li><span><b>Refused both reads.</b> Both reads were refused. The site keeps a partial score from the files our scanner could reach.</span></li>
          </ol>
          <p className="small muted">"Readable" means read by our scanner or by the second read. The main average covers readable sites only. The all-sites average also includes partial scores. We say "refused" only for explicit refusals (HTTP 401, 403 or 429, or a challenge page). Timeouts and server errors are "not read" or "unavailable".</p>
        </div>
      </Section>

      {m.status !== 'ready' ? <Section title="Checks"><Pending what="The methodology" status={m.status} /></Section> : (
        <>
          <Section title="Layer weights by category" note="Points available per layer, out of 100.">
            <div className="tablewrap">
              <table className="t weights">
                <thead><tr><th className="sticky-col">Layer</th>{cols.map((c) => <th key={c.id} className="n">{c.title}</th>)}</tr></thead>
                <tbody>
                  {LAYERS.map((L) => (
                    <tr key={L.id}><td className="sticky-col"><b style={{ fontWeight: 550 }}>{L.name}</b> <span className="faint small">· {L.q}</span></td>{cols.map((c) => <td key={c.id} className="n num">{d.weights[c.id][L.id] ?? '—'}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          {LAYERS.map((L) => {
            const cs = (d.checks || []).filter((c) => c.layer === L.id);
            if (!cs.length) return null;
            return (
              <Section key={L.id} title={`${L.name}: ${cs.length} checks`} note={L.q}>
                <div className="tablewrap">
                  <table className="t">
                    <thead><tr><th className="sticky-col">Check</th><th>What it tests</th><th>Why it matters</th>{cols.filter((c) => c.id !== 'default').map((c) => <th key={c.id} className="n">{c.title}</th>)}</tr></thead>
                    <tbody>
                      {cs.map((c) => (
                        <tr key={c.id}>
                          <td className="sticky-col" style={{ minWidth: 170, whiteSpace: 'normal' }}><b style={{ fontWeight: 550 }}>{c.label}</b>{c.categorySpecific && <div><span className="tag">category specific</span></div>}</td>
                          <td className="wrap">{c.test || c.what}</td>
                          <td className="wrap muted">{c.why}</td>
                          {cols.filter((x) => x.id !== 'default').map((x) => {
                            const v = c.max && c.max[x.id];
                            return <td key={x.id} className="n num">{v ? v : <span className="faint">—</span>}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            );
          })}

          {d.limits && d.limits.length > 0 && <Section title="Limits"><Limits items={d.limits} /></Section>}
          {d.sources && d.sources.length > 0 && (
            <Section title="Standards we check against">
              <div className="card pad"><ul className="limits">{d.sources.map((s, i) => <li key={i}><Src s={s} /></li>)}</ul></div>
            </Section>
          )}
        </>
      )}
    </>
  );
}
