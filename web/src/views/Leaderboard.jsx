import React, { useCallback, useMemo, useState } from 'react';
import { ScoreCell, Grade, StancePill, ResultStatus, Icon } from '../ui.jsx';
import { siteList, isSecondRead, refusalLabel } from '../lib/data.js';
import { SiteDetail, Drawer } from './SiteDetail.jsx';

const COLS = [
  { id: 'rank', label: '#', n: true },
  { id: 'name', label: 'Site' },
  { id: 'score', label: 'Score', get: (s) => s.score },
  { id: 'grade', label: 'Grade', get: (s) => s.score },
  { id: 'discover', label: 'Discover', n: true, get: (s) => s.layers && s.layers.discover && s.layers.discover.pct },
  { id: 'read', label: 'Read', n: true, get: (s) => s.layers && s.layers.read && s.layers.read.pct },
  { id: 'act', label: 'Act', n: true, get: (s) => s.layers && s.layers.act && s.layers.act.pct },
  { id: 'pay', label: 'Pay', n: true, get: (s) => s.layers && s.layers.pay && s.layers.pay.pct },
  { id: 'stance', label: 'AI agents', get: (s) => ({ open: 0, mixed: 1, challenged: 2, blocked: 3 }[(s.signals || {}).aiAgents] ?? 4) },
  { id: 'paysig', label: 'Pay or licensing signals', get: (s) => ((s.signals || {}).payProtocols || []).length },
];

export function Leaderboard({ results, category }) {
  const all = siteList(results);
  const [sort, setSort] = useState({ id: 'score', dir: -1 });
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState('');
  const [open, setOpen] = useState(null);
  const segments = useMemo(() => [...new Set(all.map((s) => s.segment).filter(Boolean))].sort(), [all]);

  const ranked = useMemo(() => {
    const done = all.filter((s) => typeof s.score === 'number').sort((a, b) => b.score - a.score);
    const rank = new Map(done.map((s, i) => [s.domain, i + 1]));
    return all.map((s) => ({ ...s, _rank: rank.get(s.domain) ?? null }));
  }, [all]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let r = ranked.filter((s) => (!seg || s.segment === seg) && (!ql || (s.name || '').toLowerCase().includes(ql) || (s.domain || '').includes(ql)));
    const col = COLS.find((c) => c.id === sort.id);
    const get = sort.id === 'rank' ? (s) => s._rank : sort.id === 'name' ? (s) => (s.name || s.domain).toLowerCase() : col.get;
    r = [...r].sort((a, b) => {
      const va = get(a); const vb = get(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (va < vb) return -1 * sort.dir;
      if (va > vb) return 1 * sort.dir;
      return 0;
    });
    return r;
  }, [ranked, q, seg, sort]);

  const toggle = (id) => setSort((s) => (s.id === id ? { id, dir: -s.dir } : { id, dir: id === 'name' || id === 'rank' || id === 'stance' ? 1 : -1 }));
  const close = useCallback(() => setOpen(null), []);
  const current = open && all.find((s) => s.domain === open);

  if (!all.length) return <div className="state"><b>No sites scanned yet</b><span>Results will appear here when the scan of this category finishes.</span></div>;

  return (
    <>
      <div className="toolbar">
        <div className="left">
          <div style={{ position: 'relative', width: 220, maxWidth: '100%' }}>
            <input className="input" style={{ height: 34, paddingLeft: 32 }} placeholder="Filter sites" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter sites by name or domain" />
            <span style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-3)' }}><Icon name="search" /></span>
          </div>
          {segments.length > 1 && (
            <select className="select" style={{ height: 34, width: 'auto', maxWidth: 240 }} value={seg} onChange={(e) => setSeg(e.target.value)} aria-label="Segment">
              <option value="">Segment: All</option>
              {segments.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
        </div>
        <span className="small faint num">{rows.length} of {all.length} sites · select a row for detail</span>
      </div>
      <div className="tablewrap">
        <table className="t">
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.id} className={(c.n ? 'n ' : '') + (sort.id === c.id ? 'on ' : '') + (c.id === 'name' ? 'sticky-col' : '')} aria-sort={sort.id === c.id ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                  <button onClick={() => toggle(c.id)}>
                    {c.label}
                    <Icon name={sort.id === c.id ? (sort.dir > 0 ? 'up' : 'down') : 'sort'} className="icon" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const sg = s.signals || {};
              const pays = [...(sg.payProtocols || [])];
              if (category === 'news-media' && sg.paywall && sg.paywall !== 'none' && sg.paywall !== 'unknown') pays.push(sg.paywall + ' paywall');
              return (
                <tr key={s.domain} className={'click' + (open === s.domain ? ' sel' : '')} tabIndex={0}
                  onClick={() => setOpen(s.domain)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(s.domain); } }}
                  aria-label={`Open detail for ${s.name || s.domain}`}>
                  <td className="n faint num">{s._rank ?? '—'}</td>
                  <td className="site sticky-col"><b>{s.name || s.domain}</b><span>{s.domain}</span></td>
                  <td>{typeof s.score === 'number' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <ScoreCell score={s.score} />
                      {s.status === 'blocked' && <span className="pill fail" style={{ alignSelf: 'flex-start' }} title="Partial score from the pages we could reach">{refusalLabel(s)}</span>}
                      {isSecondRead(s) && <span className="tag" style={{ alignSelf: 'flex-start' }} title="Our scanner was refused; scored from a second read">Second read</span>}
                    </div>
                  ) : <ResultStatus s={s.status} />}</td>
                  <td><Grade g={s.grade} /></td>
                  {['discover', 'read', 'act', 'pay'].map((L) => (
                    <td className="n num" key={L}>{typeof s.score === 'number' && s.layers && s.layers[L] ? s.layers[L].pct + '%' : <span className="faint">—</span>}</td>
                  ))}
                  <td><StancePill s={sg.aiAgents} /></td>
                  <td>{pays.length ? <div className="chips" style={{ flexWrap: 'nowrap' }}>{pays.map((p) => <span className="tag" key={p}>{p}</span>)}</div> : <span className="faint">None found</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Drawer open={!!current} onClose={close} title="Site detail">
        <SiteDetail r={current} />
      </Drawer>
    </>
  );
}
