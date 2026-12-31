import { newSession, pair, publicUrl } from './network.mjs'
import { page, local, pickDetail, json } from './page.mjs'
import { categories, SCANNER_VERSION, NEWS, weights } from './rubric.mjs'
import { evaluate } from './score.mjs'
import { setTimeout as delay } from 'node:timers/promises'
function refusalFor(r, where) {
  const sample = r.body.slice(0, 80000) + '\n' + Object.keys(r.h).join('\n')
  const vendor = /datadome|captcha-delivery/i.test(sample)
    ? 'DataDome'
    : /px-captcha|perimeterx/i.test(sample)
      ? 'PerimeterX'
      : /akamai|edgesuite.net/i.test(sample)
        ? 'Akamai'
        : /cf-mitigated|cloudflare|cf_chl_|cf-ray/i.test(sample)
          ? 'Cloudflare'
          : 'unknown'
  return { httpStatus: r.status, vendor, where }
}
export { SCANNER_VERSION }
const agents = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Meta-ExternalAgent',
  'Amazonbot',
  'Bytespider',
]
const html = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1'
export async function scanSite(input, opts = {}) {
  let category = categories.includes(opts?.category) ? opts.category : 'default'
  const signals = {
    aiAgents: 'unknown',
    blockedAgents: [],
    llmsTxt: false,
    markdown: false,
    structuredData: [],
    mcp: 'none',
    payProtocols: [],
    serverRenderedTextPct: null,
    staticTextWords: null,
  }
  if (category === NEWS) signals.paywall = 'unknown'
  const result = {
    domain: '',
    name: '',
    owner: '',
    segment: '',
    category,
    url: '',
    scannedAt: new Date().toISOString(),
    scannerVersion: SCANNER_VERSION,
    status: 'error',
    score: null,
    grade: null,
    layers: Object.fromEntries(
      Object.entries(weights[category]).map(([k, max]) => [k, { max, points: 0, pct: 0 }]),
    ),
    checks: [],
    blockers: [],
    signals,
    errors: [],
  }
  const replay = !!opts?.transport
  const session = newSession(opts?.retryUnreachable ? 20000 : 10000, opts?.transport)
  if (replay) {
    result.vantage = 'assistant-fetch'
    result.note =
      "Our own scanner was refused. Scored from a second read through a commercial AI assistant's page-fetching service; that read can include content produced by JavaScript and carries no response headers."
  }
  const progress = (step) => {
    try {
      Promise.resolve(opts?.onProgress?.(step)).catch(() => {})
    } catch {}
  }
  const finish = (status, reason) => {
    result.status = status
    if (reason) result.errors.push(reason)
    result.requests = session.log.map((r) => {
      const { kind, url, status, ms, reason, truncated, redirect } = r
      if (reason && (![404, 410].includes(status) || ['entry', 'detail'].includes(kind)))
        result.errors.push(kind + ': ' + reason)
      if (truncated)
        result.errors.push(
          kind +
            ': read first ' +
            (['entry', 'detail'].includes(kind)
              ? '8 megabytes'
              : kind === 'robots'
                ? '512 kilobytes'
                : '1 megabyte'),
        )
      return {
        kind,
        url: url.split(/[?#]/)[0].slice(0, 800),
        status,
        ms,
        ...(reason && { reason }),
        ...(redirect && { redirect }),
        ...(truncated && { truncated }),
      }
    })
    result.errors = [...new Set(result.errors)]
    progress('complete')
    return result
  }
  try {
    progress('discover')
    const raw = String(input).trim()
    const u = publicUrl(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw)
    result.domain = result.name = u.hostname
    result.url = u.href
    let entry = await session.get(u.href, 'entry', html, 8000000)
    if (replay && !entry.status) {
      for (const [kind, path] of [
        ['robots', '/robots.txt'],
        ['llms', '/llms.txt'],
        ['sitemap', '/sitemap.xml'],
      ])
        await session.get(u.origin + path, kind)
      return finish('unreachable', 'Not fetched yet')
    }
    if (!replay && entry.blocked && [200, 403, 503].includes(entry.status) && !entry.h['retry-after']) {
      await delay(2200)
      const second = await session.get(entry.url, 'entry', html, 8000000)
      if (second.ok || second.blocked) entry = second
    }
    result.partial = !!entry.blocked
    if (entry.blocked) {
      signals.aiAgents = [401, 402, 403, 451].includes(entry.status) ? 'blocked' : 'challenged'
      result.refusal = refusalFor(entry, 'homepage')
    }
    if (!entry.ok && !entry.blocked) return finish('unreachable')
    result.url = entry.url
    if (
      !entry.blocked &&
      !/<(?:html|head|body|title|main|div|p|article|!doctype html)\b/i.test(entry.body)
    )
      return finish('error', 'No readable web page returned')
    let p = page(entry.blocked ? { ...entry, body: '' } : entry)
    const maintenance = !replay && !entry.blocked && p.words < 100 && entry.body.length < 65000 &&
      /\b(?:maintenance|be right back|temporarily unavailable|working on it)\b/i.test(p.title + ' ' + p.text)
    const tooShort = !entry.blocked && p.words < 5 && !p.records.length && !p.shell
    if (!entry.blocked) {
      if (
        /^(?:404|50[0234]|page not found|service unavailable|site unavailable|domain for sale|bad gateway|website unavailable)/i.test(
          p.title,
        ) ||
        /this domain (?:is|may be) for sale|buy this domain today|the domain .*? is for sale/i.test(
          p.text.slice(0, 400),
        )
      )
        return finish('unreachable', 'Unavailable or parked site')
      if (replay && tooShort)
        return finish('error', 'Not enough evidence of a real page')
      if (replay) signals.assistantTextWords = p.words
      else signals.staticTextWords = p.words
    }
    const origin = new URL(entry.url).origin
    const files = { entry }
    const get = async (k, path, accept, limit) => {
      files[k] = await session.get(new URL(path, origin).href, k, accept, limit)
      return files[k]
    }
    const body = (k) => (files[k]?.ok ? files[k].body : '')
    session.setPolicy(origin, '')
    const robot = await get('robots', '/robots.txt', 'text/plain,*/*;q=0.1', 512000)
    const rules = /<(?:html|body|!doctype html)\b/i.test(body('robots')) ? '' : body('robots')
    const policy = session.setPolicy(origin, rules)
    const named = [...rules.matchAll(/^\s*User-agent\s*:\s*([^#\s]+)/gim)].map((m) => m[1].toLowerCase())
    const explicit = agents.filter((a) => named.includes(a.toLowerCase()))
    const denied = agents.filter((a) => policy.isAllowed(p.url, a) === false)
    const readers = denied.filter((a) => agents.slice(0, 6).includes(a))
    signals.blockedAgents = denied
    signals.namedAgents = explicit
    if (!entry.blocked)
      signals.aiAgents = !named.length
        ? 'unknown'
        : denied.length === agents.length
          ? 'blocked'
          : denied.length
            ? 'mixed'
            : 'open'
    const maps = policy.getSitemaps()
    const localMaps = maps.map((m) => local(m, p.url)).filter(Boolean)
    const preferred = localMaps.find((m) =>
      category === NEWS ? /news/i.test(m) : /products|inventory|events/i.test(m),
    )
    progress('read')
    if (replay) {
      await get('llms', '/llms.txt')
      await get('sitemap', '/sitemap.xml')
    } else
      await pair([
        () => get('sitemap', preferred || localMaps[0] || '/sitemap.xml'),
        () => get('llms', '/llms.txt'),
      ])
    const map = /<(?:urlset|sitemapindex)\b/i.test(body('sitemap')) ? body('sitemap') : ''
    let detail = entry.blocked || maintenance || tooShort ? null : pickDetail(p, category, map)
    let inner
    const paths =
      category === NEWS
        ? { rsl: '/license.xml', tdm: '/.well-known/tdmrep.json', ai: '/ai.txt' }
        : { ucp: '/.well-known/ucp', acp: '/.well-known/acp.json' }
    progress('act')
    const tasks = []
    if (detail)
      tasks.push(async () => {
        const r = await get('detail', detail, html, 8000000)
        if (r.blocked) {
          result.partial = true
          result.refusal = refusalFor(r, 'inner page')
        }
        if (r.ok && r.url !== p.url && /<(?:html|head|body|!doctype html)\b/i.test(r.body)) {
          const q = page(r)
          if (
            !/^(404|page not found|access denied|service unavailable)/i.test(q.title) &&
            (q.title !== p.title || q.text !== p.text)
          )
            inner = q
        }
      })
    tasks.push(
      ...Object.entries({
        ...paths,
        card: '/.well-known/agent-card.json',
        catalog: '/.well-known/ai-catalog.json',
        openid: '/.well-known/openid-configuration',
      }).map(
        ([key, path]) =>
          () =>
            get(key, path),
      ),
    )
    if (replay) {
      for (const task of tasks) await task()
    } else await pair(tasks)
    progress('pay')
    if (
      !p.links.some(
        (l) => /text\/markdown/i.test(l.type) || (/alternate/i.test(l.rel) && /\.md$/i.test(l.href)),
      )
    ) {
      if (!entry.blocked && !replay) await get('markdown', p.url, 'text/markdown')
      if (!/^text\/markdown/i.test(files.markdown?.h['content-type'] || ''))
        await get('full', '/llms-full.txt')
    }
    if (!replay && !entry.blocked) {
      const repeated = robot.ok && robot.body === entry.body &&
        Object.values(files).filter(r => r.ok && !['entry','robots','markdown','detail'].includes(r.kind) &&
          r.url !== entry.url && r.body === entry.body).length >= 2
      if (maintenance || repeated) {
        const reason = repeated
          ? 'The site returned the same placeholder for its home page, robots.txt and other addresses. No real page was available.'
          : 'The site returned a temporary maintenance notice instead of its home page.'
        result.errors.unshift(reason)
        result.partial = true
        result.refusal = { ...refusalFor(entry, 'homepage'), reason }
        signals.aiAgents = 'challenged'
        signals.staticTextWords = null
        entry.blocked = reason
        for (const r of Object.values(files)) if (r.body === entry.body) r.ok = false
        p = page({ ...entry, body: '' })
        inner = detail = null
      } else if (tooShort) return finish('error', 'Not enough evidence of a real page')
    }
    const facts = {
      p,
      inner,
      files,
      body,
      detail,
      entry,
      rules,
      maps,
      map,
      named,
      explicit,
      readers,
      denied,
      robot,
      doc: (k) => json(body(k)),
    }
    evaluate(result, facts)
    return finish(entry.blocked ? 'blocked' : 'complete')
  } catch (e) {
    if (process.env.ARI_DEBUG) console.error(e)
    result.score = result.grade = null
    return finish(
      'error',
      result.url ? 'Could not interpret this page' : 'Enter a public website address',
    )
  }
}
