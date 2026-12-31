// Generates small SAMPLE fixtures in the shapes the front end expects, for front-end development only.
import fs from 'fs';
const out = new URL('./data/', import.meta.url).pathname;
for (const d of ['results', 'reports', 'news', 'sites']) fs.mkdirSync(out + d, { recursive: true });
const cats = ['news-media', 'car-retail', 'cpg', 'events', 'casinos-hospitality', 'sweepstakes'];
const W = { default: { discover: 20, read: 30, act: 40, pay: 10 }, 'news-media': { discover: 20, read: 30, act: 20, pay: 30 } };
const checks = [
  ['robots_ai_rules', 'discover', 'AI agent rules in robots.txt', 4],
  ['sitemap', 'discover', 'XML sitemap', 4],
  ['llms_txt', 'discover', 'llms.txt file', 6],
  ['structured_data', 'discover', 'Structured data (schema.org)', 6],
  ['server_text', 'read', 'Text available without JavaScript', 12],
  ['markdown', 'read', 'Markdown version of pages', 8],
  ['honest_access', 'read', 'Our honest request was served', 10],
  ['mcp', 'act', 'Model Context Protocol (MCP) endpoint', 15],
  ['product_api', 'act', 'Machine-readable offers or inventory', 15],
  ['pay_protocol', 'pay', 'Agent payment or licensing protocol', 6],
  ['license_terms', 'pay', 'Machine-readable license terms', 4],
];
let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const grade = (s) => (s >= 90 ? 'A' : s >= 75 ? 'B' : s >= 60 ? 'C' : s >= 40 ? 'D' : 'F');
const methodology = { version: '0.1', scannerVersion: '0.1.0-sample', weights: { default: W.default, 'news-media': W['news-media'] }, checks: [], limits: ['Sample methodology for development.'], sources: [{ name: 'robots.txt standard (RFC 9309)', url: 'https://www.rfc-editor.org/rfc/rfc9309' }] };
for (const [id, layer, label, max] of checks) methodology.checks.push({ id, layer, label, test: 'Sample: tests whether ' + label.toLowerCase() + ' is present.', why: 'Sample reason.', max: { default: max, 'news-media': max }, categorySpecific: false });
fs.writeFileSync(out + 'methodology.json', JSON.stringify(methodology, null, 1));
for (const cat of cats) {
  const sites = JSON.parse(fs.readFileSync(new URL(`../../data/sites/${cat}.json`, import.meta.url)));
  fs.writeFileSync(out + `sites/${cat}.json`, JSON.stringify(sites));
  const w = W[cat] || W.default;
  const res = sites.slice(0, 14).map((s, i) => {
    const status = i === 5 ? 'blocked' : i === 9 ? 'unreachable' : 'complete';
    const cs = checks.map(([id, layer, label, max]) => {
      const scale = w[layer] / { discover: 20, read: 30, act: 40, pay: 10 }[layer];
      const m = Math.round(max * scale);
      const r = rnd(); const st = r > 0.6 ? 'pass' : r > 0.35 ? 'warn' : 'fail';
      const p = st === 'pass' ? m : st === 'warn' ? Math.round(m / 2) : 0;
      return { id, layer, label, status: st, points: p, max: m, categorySpecific: false, evidence: st === 'pass' ? 'Sample: found and valid.' : 'Sample: not found at the expected location.', fix: st === 'pass' ? '' : 'Sample fix: publish ' + label.toLowerCase() + '.' };
    });
    const layers = {};
    for (const L of ['discover', 'read', 'act', 'pay']) { const pts = cs.filter((c) => c.layer === L).reduce((a, c) => a + c.points, 0); const mx = cs.filter((c) => c.layer === L).reduce((a, c) => a + c.max, 0); layers[L] = { points: pts, max: mx, pct: Math.round((pts / mx) * 100) }; }
    const score = Math.round(Object.values(layers).reduce((a, l) => a + l.points, 0) / Object.values(layers).reduce((a, l) => a + l.max, 0) * 100);
    const blockers = cs.map((c) => ({ id: c.id, label: c.label, lost: c.max - c.points, fix: c.fix })).filter((b) => b.lost > 0).sort((a, b) => b.lost - a.lost).slice(0, 3);
    const stance = ['open', 'mixed', 'challenged', 'blocked'][Math.floor(rnd() * 4)];
    const base = { ...s, category: cat, url: `https://www.${s.domain}/`, scannedAt: '2026-12-31T15:00:00Z', scannerVersion: '0.1.0-sample', status };
    if (status !== 'complete') return { ...base, score: null, grade: null, layers: null, checks: [], blockers: [], signals: { aiAgents: status === 'blocked' ? 'blocked' : 'open', blockedAgents: [], payProtocols: [] }, errors: [status === 'blocked' ? 'HTTP 403 with bot challenge page' : 'Connection timed out after 10 s'] };
    return { ...base, score, grade: grade(score), layers, checks: cs, blockers, signals: { aiAgents: stance, blockedAgents: stance === 'open' ? [] : ['GPTBot', 'CCBot'], llmsTxt: rnd() > 0.5, markdown: rnd() > 0.7, structuredData: ['Organization', 'Product'], mcp: rnd() > 0.85 ? 'declared' : 'none', payProtocols: rnd() > 0.7 ? ['RSL'] : [], paywall: cat === 'news-media' ? 'metered' : undefined, serverRenderedTextPct: i % 4 === 0 ? null : Math.round(rnd() * 100) }, errors: [] };
  });
  fs.writeFileSync(out + `results/${cat}.json`, JSON.stringify({ category: cat, scannedAt: '2026-12-31T15:00:00Z', scannerVersion: '0.1.0-sample', weights: w, sites: res }, null, 1));
  if (cat === 'sweepstakes') continue;
  fs.writeFileSync(out + `reports/${cat}.json`, JSON.stringify({
    category: cat, title: cat, asOf: '2026-12-31', headline: 'Sample headline: the average site scored 48 out of 100, and most lose points on Act.',
    tiles: [{ value: '48', label: 'average score out of 100 across 14 sites (sample)' }, { value: '3', label: 'sites with a machine-readable license (sample)' }, { value: '21%', label: 'share that challenge AI agents (sample)' }],
    whatReadyMeans: 'Sample text. An AI agent needs to find the site, read it without running JavaScript, act on its offers and pay.',
    findings: [1, 2, 3, 4].map((n) => ({ title: 'Sample finding ' + n, body: 'Sample body with a number: 6 of 14 sites.', sites: [sites[n].domain] })),
    market: [{ claim: 'Sample outside fact.', kind: 'measured', source: 'Example Source', url: 'https://example.com', date: '2026-11-12' }, { claim: 'Sample forecast.', kind: 'forecast', source: 'Example Analyst', url: 'https://example.com', date: '2026-10-01' }],
    moneyPath: 'Sample money path.', actions: ['Publish an llms.txt file.', 'Serve text without JavaScript.', 'Expose offers as structured data.', 'State licensing terms.'], limits: ['Sample limit.'],
  }, null, 1));
}
const art = (i) => ({ id: 'a' + i, title: 'Sample article ' + i, section: 'Business', words: 900, summary: 'Sample summary ' + i, bodyMarkdown: '# Sample article ' + i + '\n\nThis is fictional sample text for development. '.repeat(8) });
fs.writeFileSync(out + 'news/getting-paid.json', JSON.stringify({
  title: 'Getting paid by AI agents (sample)', headline: 'Sample headline.',
  stack: ['Source', 'Harness', 'Ledger', 'Mark'].map((l) => ({ layer: l, what: 'Sample what for ' + l, publisherAction: 'Sample action', checkIds: ['llms_txt'] })),
  pricingDoctrine: [{ use: 'Training and fine-tuning', mode: 'fixed up front', why: 'permanent, not observable per use', example: 'Sample' }, { use: 'Grounding answers', mode: 'per event', why: 'observable per read', example: 'Sample' }],
  market: [{ claim: 'Sample', kind: 'disclosed', source: 'Example', url: 'https://example.com', date: '2026-01-01' }],
  plans: [{ id: 'discover', name: 'Discover', price: 0, unit: 'free', includes: 'headline, summary, link, license terms', meter: 'none' }, { id: 'read', name: 'Read', price: 0.02, unit: 'per article read for grounding', includes: 'full text as Markdown', meter: 'per event' }, { id: 'subscribe', name: 'Agent subscription', price: 250, unit: 'per agent per month', includes: 'full text', quota: 20000, overage: 0.01 }, { id: 'license', name: 'Training license', price: 0, unit: 'fixed annual, negotiated', includes: 'archive for training' }],
  demoPublisher: { name: 'The Harbor Ledger (fictional)', articles: [1, 2, 3, 4, 5, 6].map(art) },
  simulation: { label: 'Simulation, not a forecast', inputs: [
    { id: 'monthlyAgentReads', label: 'Agent reads per month', default: 400000, min: 0, max: 5000000, step: 10000, unit: 'reads' },
    { id: 'paidShare', label: 'Share of reads that are paid', default: 40, min: 0, max: 100, step: 1, unit: '%' },
    { id: 'subscribedAgents', label: 'Subscribed agents', default: 12, min: 0, max: 200, step: 1, unit: 'agents' },
    { id: 'readsPerSubscriber', label: 'Reads per subscribed agent', default: 25000, min: 0, max: 100000, step: 500, unit: 'reads' },
    { id: 'trainingLicenseAnnual', label: 'Training license per year', default: 1000000, min: 0, max: 20000000, step: 50000, unit: 'USD' }], formulaText: 'Sample formula text.', notes: ['Sample note.'] },
  origin: [{ title: 'Sample origin note', body: 'Sample body.' }], actions: ['Sample action.'], limits: ['Sample limit.'],
}, null, 1));
const us = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','PR','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
const ca = ['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'];
const st = ['available', 'coins-only', 'restricted', 'exited', 'not-offered', 'unknown'];
const src = { name: 'Example source', url: 'https://example.com' };
fs.writeFileSync(out + 'reports/rebet.json', JSON.stringify({
  title: 'Rebet and its sweepstakes offerings in North America (sample)', asOf: '2026-12-31', headline: 'Sample headline.', tiles: [{ value: '30', label: 'sample states' }, { value: '4', label: 'sample exits' }, { value: '2', label: 'sample' }],
  company: [{ title: 'Sample', body: 'Sample body', sources: [src] }], offerings: [{ name: 'Sample offering', what: 'Sample', currency: 'Rebet Coins / Rebet Cash', redeemable: true, sources: [src] }],
  jurisdictions: [...us.map((c) => ({ code: 'US-' + c, name: 'US ' + c, country: 'US' })), ...ca.map((c) => ({ code: 'CA-' + c, name: 'Canada ' + c, country: 'CA' })), { code: 'MX', name: 'Mexico', country: 'MX' }].map((j, i) => ({ ...j, status: st[i % 6], cashPrizes: i % 2 === 0, note: 'Sample note', law: i % 5 === 0 ? 'Sample bill' : '', source: src, asOf: '2026-12-01' })),
  timeline: [{ date: '2025-06-01', event: 'Sample event', source: src }], competitors: [{ name: 'Sample', domain: 'example.com', type: 'sweepstakes', note: 'Sample' }],
  risks: [{ title: 'Sample risk', body: 'Sample', sources: [src] }], readiness: 'Sample readiness text.', actions: ['Sample action'], limits: ['Sample limit'],
}, null, 1));
console.log('fixtures written');
