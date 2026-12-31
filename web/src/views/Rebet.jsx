import React, { useMemo, useState } from 'react';
import { useData, siteList } from '../lib/data.js';
import { Section, Pending, Tiles, Actions, Limits, Sources, Src, Paras } from '../ui.jsx';
import { Leaderboard } from './Leaderboard.jsx';
import { date } from '../lib/format.js';

const STATUS = {
  available: ['pass', 'Available'],
  'coins-only': ['accent', 'Coins only'],
  restricted: ['warn', 'Restricted'],
  exited: ['fail', 'Exited'],
  'not-offered': ['', 'Not offered'],
  unknown: ['outline', 'Unknown'],
};
const ORDER = ['available', 'coins-only', 'restricted', 'exited', 'not-offered', 'unknown'];
const COUNTRY = [['', 'All'], ['US', 'United States'], ['CA', 'Canada'], ['MX', 'Mexico']];

function StatusTag({ s }) {
  const [cls, label] = STATUS[s] || ['outline', s];
  return <span className={'pill ' + cls}><span className="dot" />{label}</span>;
}

function Jurisdictions({ list }) {
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const inCountry = list.filter((j) => !country || j.country === country);
  const counts = useMemo(() => {
    const c = {}; for (const j of inCountry) c[j.status] = (c[j.status] || 0) + 1; return c;
  }, [inCountry]);
  const rows = inCountry.filter((j) => (!status || j.status === status) && (!q || (j.name + ' ' + j.code).toLowerCase().includes(q.toLowerCase())));
  const statuses = [...ORDER.filter((s) => counts[s]), ...Object.keys(counts).filter((s) => !ORDER.includes(s))];
  return (
    <>
      <div className="toolbar">
        <div className="left">
          <div className="seg" role="group" aria-label="Country">
            {COUNTRY.map(([id, label]) => <button key={id} className={country === id ? 'on' : ''} onClick={() => setCountry(id)}>{label}</button>)}
          </div>
          <input className="input" style={{ height: 34, width: 200 }} placeholder="Find a state or province" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a jurisdiction" />
        </div>
        <span className="small faint num">{rows.length} of {list.length} jurisdictions</span>
      </div>
      <div className="status-counts" role="group" aria-label="Filter by status">
        <button className={!status ? 'on' : ''} onClick={() => setStatus('')}>All <b>{inCountry.length}</b></button>
        {statuses.map((s) => (
          <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(status === s ? '' : s)}><StatusTag s={s} /> <b>{counts[s]}</b></button>
        ))}
      </div>
      <div className="tablewrap">
        <table className="t resp">
          <thead><tr><th className="sticky-col">Jurisdiction</th><th>Status</th><th>Cash prizes</th><th>What applies</th><th>Law or regulator action</th><th>Source</th></tr></thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j.code}>
                <td className="sticky-col site"><b>{j.name}</b><span>{j.code}</span></td>
                <td data-label="Status"><StatusTag s={j.status} /></td>
                <td data-label="Cash prizes">{j.cashPrizes === true ? 'Yes' : j.cashPrizes === false ? 'No' : '—'}</td>
                <td data-label="What applies" className="wrap" style={{ minWidth: 260 }}>{j.note || '—'}</td>
                <td data-label="Law or action" className="wrap muted" style={{ minWidth: 200 }}>{j.law || '—'}</td>
                <td data-label="Source" className="wrap small" style={{ minWidth: 160 }}>{j.source ? <Src s={j.source} /> : <span className="faint">No source</span>}{j.asOf ? <div className="faint">{date(j.asOf)}</div> : null}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="muted">No jurisdictions match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Blocks({ items }) {
  if (!items || !items.length) return null;
  return (
    <div className="findings">
      {items.map((x, i) => (
        <div className="finding" key={i}>
          <span className="i">{String(i + 1).padStart(2, '0')}</span>
          <h3>{x.title}</h3>
          <p>{x.body}</p>
          {x.sources && <div style={{ gridColumn: 2 }}><Sources list={x.sources} /></div>}
        </div>
      ))}
    </div>
  );
}

export function Rebet() {
  const rep = useData('reports/rebet');
  const res = useData('results/sweepstakes');
  const d = rep.data;
  if (rep.status !== 'ready') {
    return (<><header className="ph"><h1>Rebet and its sweepstakes offerings</h1></header><Pending what="The Rebet report" status={rep.status} /></>);
  }
  const sweeps = siteList(res.data);
  return (
    <>
      <header className="ph">
        <div className="eyebrow">Company report{d.asOf ? ` · As of ${date(d.asOf)}` : ''}</div>
        <h1>{d.title}</h1>
        {d.headline && <p className="lede">{d.headline}</p>}
      </header>
      <Tiles tiles={d.tiles} />

      {d.company && d.company.length > 0 && <Section title="The company"><Blocks items={d.company} /></Section>}

      {d.offerings && d.offerings.length > 0 && (
        <Section title="Offerings">
          <div className="tablewrap">
            <table className="t resp">
              <thead><tr><th>Offering</th><th>What it is</th><th>Currency</th><th>Redeemable for prizes</th><th>Sources</th></tr></thead>
              <tbody>{d.offerings.map((o, i) => (
                <tr key={i}>
                  <td className="wrap" style={{ fontWeight: 550, minWidth: 160, maxWidth: 220 }}>{o.name}</td>
                  <td data-label="What it is" className="wrap" style={{ minWidth: 260 }}>{o.what}</td>
                  <td data-label="Currency" className="wrap">{o.currency}</td>
                  <td data-label="Redeemable">{o.redeemable === true ? 'Yes' : o.redeemable === false ? 'No' : '—'}</td>
                  <td data-label="Sources" className="wrap small" style={{ minWidth: 150 }}>{(o.sources || []).map((s, j) => <div key={j}><Src s={s} /></div>)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Section>
      )}

      {d.jurisdictions && d.jurisdictions.length > 0 && (
        <Section title="Where it operates" note="Every US state plus the District of Columbia and Puerto Rico, every Canadian province and territory, and Mexico.">
          <Jurisdictions list={d.jurisdictions} />
        </Section>
      )}

      {d.timeline && d.timeline.length > 0 && (
        <Section title="Timeline">
          <div className="card pad">
            <div className="timeline">
              {d.timeline.map((t, i) => (
                <div className="tl" key={i}>
                  <div className="d">{date(t.date)}</div>
                  <div>{t.event}</div>
                  {t.source && <div className="srcs"><Src s={t.source} /></div>}
                </div>
              ))}
            </div>
          </div>
        </Section>
      )}

      {d.competitors && d.competitors.length > 0 && (
        <Section title="Competitors">
          <div className="tablewrap">
            <table className="t resp">
              <thead><tr><th>Company</th><th>Type</th><th>Note</th></tr></thead>
              <tbody>{d.competitors.map((c, i) => (
                <tr key={i}>
                  <td className="site"><b>{c.name}</b>{c.domain && <span>{c.domain}</span>}</td>
                  <td data-label="Type" className="wrap">{c.type}</td>
                  <td data-label="Note" className="wrap muted" style={{ minWidth: 260 }}>{c.note}{c.sources && <Sources list={c.sources} />}{c.source && <div className="srcs"><Src s={c.source} /></div>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Section>
      )}

      {d.risks && d.risks.length > 0 && <Section title="Risks"><Blocks items={d.risks} /></Section>}

      <Section title="Our readiness result" note="From our scanner, run on Rebet and comparable sweepstakes sites.">
        {d.readiness && !/filled by \/root/i.test(d.readiness) && <div className="callout" style={{ marginBottom: 16 }}><Paras text={d.readiness} /></div>}
        {res.status === 'ready' && sweeps.length ? <Leaderboard results={res.data} category="sweepstakes" /> : <Pending what="The sweepstakes scan" status={res.status} />}
      </Section>

      {d.actions && d.actions.length > 0 && <Section title="What to do, in order"><Actions items={d.actions} /></Section>}
      {d.limits && d.limits.length > 0 && <Section title="Limits of this report"><Limits items={d.limits} /></Section>}
    </>
  );
}
