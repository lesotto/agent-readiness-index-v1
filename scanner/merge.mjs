// Offline reconciliation of two saved runs. Never contacts a site.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { methodology, categories } from './rubric.mjs'
const [category, priorPath] = process.argv.slice(2)
if (!categories.includes(category) || !priorPath)
  throw Error('Expected category and path to prior snapshot')
const currentPath = new URL('../data/results/' + category + '.json', import.meta.url)
const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
const [current, prior] = await Promise.all([read(currentPath), read(priorPath)])
if (current.category !== prior.category || current.scannerVersion !== prior.scannerVersion)
  throw Error('Snapshots differ in scope')
const earlier = new Map(prior.sites.map((x) => [x.domain, x]))
const retained = []
for (const [i, r] of current.sites.entries()) {
  const p = earlier.get(r.domain)
  if (['rebet.app', 'trivelta.com', 'boydgaming.com'].includes(r.domain)) continue
  if (r.status === 'complete' || p?.status !== 'complete' || p.scannedAt >= r.scannedAt) continue
  retained.push(r.domain)
  p.signals.refusedOnRepeat = true
  p.signals.paidLane = p.signals.paidLane ?? p.requests.some((x) => x.status === 402)
  p.note = 'Read on first pass; a repeat pass was refused (rate limit or bot protection)'
  p.repeat = { scannedAt: r.scannedAt, status: r.status, refusal: r.refusal, errors: r.errors }
  p.errors = p.errors.map((x) =>
    x.replace(/: response size limit$/, ': read first 450 kilobytes on initial pass'),
  )
  for (const x of p.checks)
    if (x.evidence.startsWith('No matching declaration in '))
      x.evidence = 'No matching evidence for ' + x.label + ' in the first sample'
  current.sites[i] = p
}
const valid = current.sites.filter((x) => x.score !== null).sort((a, b) => b.score - a.score)
const avg = (arr) =>
  arr.length ? Number((arr.reduce((s, x) => s + x.score, 0) / arr.length).toFixed(1)) : null
const readable = valid.filter((x) => x.status === 'complete')
const n = valid.length
current.summary = {
  n: current.sites.length,
  scored: n,
  blocked: n - readable.length,
  unreachable: current.sites.length - n,
  avgAll: avg(valid),
  avgReadable: avg(readable),
  median: n ? (valid[Math.floor(n / 2)].score + valid[Math.floor((n - 1) / 2)].score) / 2 : null,
}
if (retained.length) {
  const tmp = new URL(currentPath + '.tmp')
  await writeFile(tmp, JSON.stringify(current, null, 2) + '\n')
  await rename(tmp, currentPath)
}
await writeFile(
  new URL('../data/methodology.json', import.meta.url),
  JSON.stringify(methodology, null, 2) + '\n',
)
console.log(category, current.summary, retained)
