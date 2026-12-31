import test from 'node:test'
import assert from 'node:assert/strict'
import { scanSite } from './index.mjs'
import { categories, methodology } from './rubric.mjs'
import { challenge, publicUrl, UA } from './network.mjs'
import { page, pickDetail } from './page.mjs'
import { readFile, readdir, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { replayTransport } from './replay.mjs'

function validate(r) {
  if (['unreachable', 'error'].includes(r.status)) {
    assert.equal(r.score, null)
    return
  }
  const total = r.checks.reduce((n, x) => n + x.points, 0)
  const eligible = r.checks.reduce((n, x) => n + x.max, 0)
  assert.equal(r.score, Math.round((total * 100) / eligible))
  assert.equal(eligible, r.vantage === 'assistant-fetch' ? r.eligibleMax : 100)
  assert.equal(
    total,
    Object.values(r.layers).reduce((n, x) => n + x.points, 0),
  )
  assert.ok(r.checks.length >= 35 && r.checks.length <= 50)
  assert.equal(
    r.grade,
    r.score >= 90 ? 'A' : r.score >= 75 ? 'B' : r.score >= 60 ? 'C' : r.score >= 40 ? 'D' : 'F',
  )
  for (const x of r.checks) {
    assert.ok(Number.isInteger(x.points) && x.points >= 0 && x.points <= x.max)
    assert.ok(x.evidence)
    assert.ok(['pass', 'na'].includes(x.status) ? x.fix === '' : !!x.fix)
  }
  assert.deepEqual(
    r.blockers.map((x) => x.lost),
    r.checks
      .map((x) => x.max - x.points)
      .filter(Boolean)
      .sort((a, b) => b - a)
      .slice(0, 3),
  )
  if (r.status === 'blocked') {
    assert.equal(r.partial, true)
    assert.equal(r.signals.staticTextWords, null)
    assert.ok(
      r.checks.filter((x) => x.layer === 'read' && x.id !== 'markdown').every((x) => x.points === 0),
    )
  }
}
test('category totals and unique checks', () => {
  const ids = methodology.checks.map((x) => x.id)
  assert.equal(ids.length, new Set(ids).size)
  for (const c of categories)
    assert.equal(
      methodology.checks.reduce((n, x) => n + x.max[c], 0),
      100,
    )
})
test('refuse non-web destinations', async () => {
  for (const url of [
    'http://localhost',
    'https://127.0.0.1',
    'http://[::1]/',
    'http://[::ffff:192.168.0.1]/',
    'http://2130706433',
    'https://foo:bar@example.com',
    'http://example.com:9000',
  ]) {
    assert.throws(() => publicUrl(url))
    assert.equal((await scanSite(url)).score, null)
  }
})
test('reject status-200 verification pages without rejecting ordinary provider scripts', () => {
  for (const text of [
    'Please wait while your request is being verified...',
    '<title>Just a moment...</title>',
    '<iframe src="/_Incapsula_Resource">',
    '<script>_cf_chl_opt = {}</script>',
  ]) {
    assert.ok(challenge(text, 200))
  }
  assert.equal(challenge('<script src="https://cloudflare.com/library.js"></script>', 200), '')
})
test('ignore scripts and cross-host pages when selecting a product', () => {
  const p = page({
    url: 'https://example.com/',
    body: '<title>Shop</title><a href="https://other.net/products/product-name">Other</a><a href="/products/example">Example</a><script>hidden</script><p hidden>Secret</p>',
  })
  assert.equal(p.words, 2)
  assert.equal(pickDetail(p, 'cpg'), 'https://example.com/products/example')
})
test('mocked public reads enforce request budget, identity, metadata and robot rules', async (t) => {
  let calls = 0,
    active = 0,
    peak = 0
  const seen = []
  const html =
    '<html lang="en"><title>Sample</title><body><h1>Sample story</h1><a href="/news/article-one-two-three-four.html">Next</a><script type="application/ld+json">{"@type":"NewsArticle","author":"Jane","publisher":"Example","datePublished":"2026-12-31","isAccessibleForFree":true}</script></body></html>'
  t.mock.method(globalThis, 'fetch', async (u, opts) => {
    calls++
    seen.push([u.pathname, opts.headers['user-agent'], opts.method])
    active++
    peak = Math.max(peak, active)
    await new Promise((r) => setImmediate(r))
    active--
    if (u.pathname === '/') return new Response(html)
    if (u.pathname === '/robots.txt')
      return new Response(
        'User-agent: GPTBot\nDisallow: /\nUser-agent: *\nDisallow: /news/\nLicense: https://example.com/license.xml',
      )
    return new Response('', { status: 404 })
  })
  const result = await scanSite('example.com', { category: 'news-media' })
  validate(result)
  assert.equal(result.status, 'complete')
  assert.deepEqual(result.signals.blockedAgents, ['GPTBot'])
  assert.ok(result.signals.payProtocols.includes('RSL'))
  assert.ok(seen.every(([p, agent, method]) => agent === UA && !method && !p.startsWith('/news/')))
  assert.ok(calls <= 15 && peak <= 2)
})
test('payment response credits only available evidence', async (t) => {
  t.mock.method(globalThis, 'fetch', async (u) =>
    u.pathname === '/'
      ? new Response('A valid TollBit Token is required', {
          status: 402,
          headers: { Link: '<https://tollbit.example.com>; rel=payment' },
        })
      : new Response('', { status: 404 }),
  )
  const r = await scanSite('example.com', { category: 'news-media' })
  validate(r)
  assert.equal(r.status, 'blocked')
  assert.equal(r.signals.paidLane, true)
  assert.ok(r.signals.payProtocols.includes('TollBit'))
})
test('offline replay sends no requests and excludes unobservable checks', async (t) => {
  let attempts = 0
  t.mock.method(globalThis, 'fetch', () => {
    attempts++
    throw Error('offline only')
  })
  const transport = async (url, { method }) => {
    assert.equal(method, 'GET')
    return {
      status: url === 'https://example.com/' ? 200 : 0,
      body: '<html><body>Example public page with several words</body></html>',
      finalUrl: url,
      headers: {},
    }
  }
  const r = await scanSite('example.com', { category: 'cpg', transport })
  assert.equal(attempts, 0)
  assert.equal(r.status, 'complete')
  assert.equal(r.signals.staticTextWords, null)
  for (const id of ['mpp', 'x402', 'server_text', 'response', 'weight', 'ucp'])
    assert.equal(r.checks.find((x) => x.id === id).status, 'na')
  assert.ok(r.eligibleMax < 100)
  validate(r)
})
test('disk replay creates a fresh ordered queue, then uses supplied pages only', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ari-fixture-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const wanted = async () => JSON.parse(await readFile(join(dir, 'wanted.json'), 'utf8'))
  const run = () => scanSite('example.com', { category: 'cpg', transport: replayTransport(dir) })
  const empty = await run()
  assert.equal(empty.status, 'unreachable')
  assert.deepEqual(await wanted(), [
    'https://example.com/',
    'https://example.com/robots.txt',
    'https://example.com/llms.txt',
    'https://example.com/sitemap.xml',
  ])
  await writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({
      'https://EXAMPLE.com': { status: 200, file: 'home.html', finalUrl: 'https://www.example.com/' },
      'https://www.example.com/robots.txt': { status: 200, file: 'robots.txt' },
      'https://www.example.com/llms.txt': { status: 404 },
    }),
  )
  await writeFile(
    join(dir, 'home.html'),
    '<html><body>Read all about our store and collections <a href="/products/demo">Demo</a></body></html>',
  )
  await writeFile(join(dir, 'robots.txt'), 'User-agent: *\nAllow: /')
  const supplied = await run()
  validate(supplied)
  assert.equal(supplied.status, 'complete')
  assert.deepEqual((await wanted()).slice(0, 3), [
    'https://www.example.com/sitemap.xml',
    'https://www.example.com/products/demo',
    'https://www.example.com/.well-known/ucp',
  ])
  assert.equal(supplied.checks.find((x) => x.id === 'llms_txt').status, 'fail')
  assert.equal(supplied.checks.find((x) => x.id === 'robots').status, 'pass')
  assert.equal(supplied.checks.find((x) => x.id === 'detail').status, 'na')
})
test('live reads exclude maintenance notices and identical placeholder documents', async (t) => {
  let body = '<html><body>Be right back</body></html>'
  let duplicate = false
  t.mock.method(globalThis, 'fetch', async u =>
    duplicate || u.pathname === '/' ? new Response(body) : new Response('', { status: 404 }))
  for (const repeated of [false,true]) {
    duplicate = repeated
    if (duplicate) body = '<html lang="en"><title>Wait</title><body><h1>This is the same page everywhere</h1></body></html>'
    const r = await scanSite('example.com', {category:'cpg'})
    assert.equal(r.status,'blocked')
    assert.equal(r.refusal.httpStatus,200)
    assert.match(r.errors[0], repeated ? /placeholder/ : /maintenance/)
    assert.equal(r.score,0)
    validate(r)
  }
})
test('saved scores and averages reconcile', async () => {
  const base = new URL('../data/results/', import.meta.url)
  // Saved results are not part of every checkout; skip quietly when they are absent.
  const names = await readdir(base).catch(() => [])
  for (const name of names.filter((x) => x.endsWith('.json'))) {
    const report = JSON.parse(await readFile(new URL(name, base)))
    const scored = report.sites.filter((x) => x.score !== null)
    const readable = report.sites.filter((x) => x.status === 'complete')
    report.sites.forEach(validate)
    const average = (rows) =>
      rows.length ? Number((rows.reduce((n, x) => n + x.score, 0) / rows.length).toFixed(1)) : null
    assert.equal(report.summary.avgAll, average(scored))
    assert.equal(report.summary.avgReadable, average(readable))
    assert.equal(report.summary.blocked, scored.length - readable.length)
  }
})
