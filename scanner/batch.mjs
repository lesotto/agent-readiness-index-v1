import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { scanSite, SCANNER_VERSION } from './index.mjs'
import { methodology, weights, categories } from './rubric.mjs'
const path = (file) => new URL('../data/' + file, import.meta.url)
const save = async (file, data) => {
  const tmp = path(file + '.' + process.pid + '.tmp')
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n')
  await rename(tmp, path(file))
}
const args = process.argv.slice(2)
if (!args.length || args.some((c) => !categories.includes(c) || c === 'default'))
  throw Error('Expected one or more categories: ' + categories.slice(1).join(', '))
await mkdir(path('results/'), { recursive: true })
await save('methodology.json', methodology)
for (const category of args) {
  const rows = JSON.parse(await readFile(path('sites/' + category + '.json'), 'utf8'))
  const sites = new Array(rows.length)
  const groups = new Map()
  for (const [i, row] of rows.entries()) {
    const host = row.domain
      .toLowerCase()
      .replace(/^www\./, '')
      .split('.')
      .slice(-2)
      .join('.')
    if (!groups.has(host)) groups.set(host, [])
    groups.get(host).push(i)
  }
  const queue = [...groups.values()]
  async function worker() {
    while (queue.length)
      for (const i of queue.shift()) {
        const row = rows[i]
        const r = await scanSite(row.domain, { category })
        sites[i] = { ...r, ...row }
        console.log(
          category,
          row.domain,
          r.status,
          r.score,
          r.signals.staticTextWords,
          r.signals.detailUrl?.slice(0, 100) || '-',
          r.errors[0] || '',
        )
      }
  }
  await Promise.all([worker(), worker(), worker()])
  for (const [i, r] of sites.entries())
    if (r.status === 'unreachable') {
      const retry = await scanSite(r.domain, { category, retryUnreachable: true })
      sites[i] = { ...retry, ...rows[i], retryAfter: r.errors[0] || 'Unreachable' }
      console.log('RETRY', category, r.domain, retry.status, retry.score)
    }
  const scannedAt = new Date().toISOString()
  const valid = sites.filter((x) => x.score !== null).sort((a, b) => b.score - a.score)
  const readable = valid.filter((x) => x.status === 'complete')
  const avg = (rows) =>
    rows.length ? Number((rows.reduce((s, x) => s + x.score, 0) / rows.length).toFixed(1)) : null
  const n = valid.length
  const summary = {
    n: sites.length,
    scored: n,
    blocked: n - readable.length,
    unreachable: sites.length - n,
    avgAll: avg(valid),
    avgReadable: avg(readable),
    median: n ? (valid[Math.floor(n / 2)].score + valid[Math.floor((n - 1) / 2)].score) / 2 : null,
  }
  await save('results/' + category + '.json', {
    category,
    scannedAt,
    scannerVersion: SCANNER_VERSION,
    weights: weights[category],
    summary,
    sites,
  })
  console.log(
    'READY',
    category,
    summary,
    'best',
    valid[0]?.domain,
    valid[0]?.score,
    'worst',
    valid.at(-1)?.domain,
    valid.at(-1)?.score,
  )
}
