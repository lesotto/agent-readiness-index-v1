import { lookup } from 'node:dns'
import { Agent } from 'undici'
import ipaddr from 'ipaddr.js'
import robotsParser from 'robots-parser'
export const UA = 'AgentReadinessIndex/0.1 (+https://fuzebox.ai; site readiness check)'
function publicLookup(host, opts, done) {
  lookup(host, { all: true, verbatim: false }, (err, rows) => {
    if (err) return done(err)
    if (!rows.length || rows.some((x) => ipaddr.parse(x.address).range() !== 'unicast'))
      return done(Error('Private network'))
    if (opts.all) return done(null, rows)
    const row = rows.find((x) => !opts.family || opts.family === x.family)
    if (row) return done(null, row.address, row.family)
    done(Error('No address'))
  })
}
const dispatcher = new Agent({
  connections: 2,
  pipelining: 1,
  connect: { lookup: publicLookup, timeout: 8500 },
  keepAliveTimeout: 1500,
})
export function publicUrl(input, base) {
  const u = new URL(input, base)
  if (
    !['http:', 'https:'].includes(u.protocol) ||
    u.port ||
    u.username ||
    u.password ||
    !/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(u.hostname) ||
    /\.(local|internal|localhost|test|invalid|home|arpa|onion)$/i.test(u.hostname) ||
    u.href.length > 2400
  )
    throw Error('Use a public website address')
  u.hash = ''
  return u
}
export function challenge(body, status, h = {}) {
  if ([401, 402, 403, 407, 429, 451].includes(status)) return 'Access refused (' + status + ')'
  if (h['cf-mitigated'] === 'challenge') return 'Site verification challenge'
  const html = body.slice(0, 120000)
  const title = html.match(/<title[^>]*>([^<]{1,250})/i)?.[1] || ''
  if (
    /just a moment|checking your browser|access denied|pardon our interruption|robot check|are you (?:a )?(?:robot|human)|attention required|please verify|one more step|security check|request (?:unsuccessful|blocked)|human verification|captcha|temporarily blocked|you have been blocked|error 403|denied access|bot challenge|sorry, you have been blocked/i.test(
      title,
    )
  )
    return 'Page title indicates an access challenge'
  if (/_cf_chl_opt|\/cdn-cgi\/challenge-platform\/[^"']*orchestrate|cf-chl-widget/i.test(html))
    return 'Cloudflare verification page'
  if (body.length < 120000) {
    if (
      /your request is being verified|one moment, please|request unsuccessful\.\s*Incapsula incident|<iframe[^>]+_Incapsula_Resource|checking your connection before proceeding|security verification required/i.test(
        html,
      )
    )
      return 'Request verification page'
    if (
      /captcha-delivery\.com|geo\.captcha|please enable js and disable any ad blocker|datadome.{0,120}captcha/i.test(
        html,
      )
    )
      return 'DataDome verification page'
    if (/px-captcha|perimeterx.{0,80}blocked|hold to confirm|press &amp; hold/i.test(html))
      return 'Human verification page'
    if (
      /you don.t have permission to access|errors\.edgesuite\.net|verify (?:that )?you(?: are|.re) (?:a )?human|confirm you.re not a robot|enable cookies to continue|unusual traffic from your|automated access to|please complete the security|this request (?:has been|was) blocked|awsWafCookieDomainList|akamai bot manager|we have detected unusual|validateCaptcha|enable javascript and cookies to continue|checking if the site connection is secure/i.test(
        html,
      )
    )
      return 'Verification or access restriction'
  }
  return ''
}
export function newSession(timeout = 10000, transport) {
  const end = Date.now() + 42000,
    log = []
  let count = 0,
    limited = false
  let policy, origin
  function setPolicy(url, text) {
    origin = new URL(url).origin
    policy = robotsParser(origin + '/robots.txt', text)
    return policy
  }
  async function get(
    input,
    kind = 'file',
    accept = 'application/json,application/xml,text/plain,text/html;q=0.9,*/*;q=0.5',
    limit = 1000000,
  ) {
    let url = String(input),
      status = 0,
      h = {}
    const start = Date.now()
    function finish(body = '', reason = '', truncated = false) {
      const ms = Date.now() - start
      const blocked = challenge(body, status, h)
      reason = blocked || reason
      const r = { kind, url, status, ms, truncated, reason }
      log.push(r)
      return { ...r, h, body, blocked, ok: status >= 200 && status < 300 && !reason }
    }
    try {
      for (let hop = 0; hop <= 4; hop++) {
        const dest = publicUrl(url)
        status = 0
        h = {}
        if (dest.origin === origin && policy?.isAllowed(url, UA) === false)
          return finish('', 'Excluded by site policy')
        if (limited) return finish('', 'Stopped after rate limit')
        if (count >= 15) return finish('', 'Request limit')
        const ms = Math.min(kind === 'entry' ? timeout : 10000, end - Date.now())
        if (ms < 100) return finish('', 'Time limit')
        count++
        const headers = { 'user-agent': UA, accept, 'accept-language': 'en-US,en;q=0.9' }
        let r
        if (transport) {
          const replay = await transport(dest.href, { method: 'GET', headers })
          if (!replay?.status) return finish('', 'Not fetched yet')
          if (replay.finalUrl) url = publicUrl(replay.finalUrl, dest).href
          r = new Response([204, 205, 304].includes(replay.status) ? null : replay.body || '', {
            headers: replay.headers || {},
            status: replay.status,
          })
        } else
          r = await fetch(dest, {
            dispatcher,
            redirect: 'manual',
            signal: AbortSignal.timeout(ms),
            headers,
          })
        status = r.status
        h = Object.fromEntries(r.headers)
        if (status === 429) limited = true
        if ([301, 302, 303, 307, 308].includes(status) && h.location) {
          await r.body?.cancel()
          const next = publicUrl(h.location, url)
          if (dest.protocol === 'https:' && next.protocol !== 'https:') {
            if (dest.hostname.replace(/^www\./, '') !== next.hostname.replace(/^www\./, ''))
              return finish('', 'Insecure redirect')
            next.protocol = 'https:'
            if (dest.href === next.href) return finish('', 'Insecure redirect')
          }
          if (kind !== 'entry' && next.pathname === '/' && dest.pathname !== '/')
            return finish('', 'Redirected to home page')
          if (
            kind !== 'entry' &&
            next.hostname.replace(/^www\./, '') !== origin?.split('://')[1]?.replace(/^www\./, '')
          )
            return finish('', 'Off-site redirect')
          log.push({ kind, url, status, ms: Date.now() - start, redirect: true })
          url = next.href
          continue
        }
        if (kind === 'markdown' && status === 200 && !/^text\/markdown/i.test(h['content-type'] || '')) {
          await r.body?.cancel()
          return finish()
        }
        const chunks = []
        let size = 0
        if (r.body)
          for await (const buf of r.body) {
            chunks.push(buf)
            size += buf.length
            if (size > limit) break
          }
        return finish(
          Buffer.concat(chunks).subarray(0, limit).toString('utf8'),
          status < 200 || status >= 300 ? 'Response ' + status : '',
          size > limit,
        )
      }
      return finish('', 'Too many redirects')
    } catch (e) {
      return finish(
        '',
        e.name === 'TimeoutError' ? 'Request timed out' : 'Could not read public address',
      )
    }
  }
  return { get, log, setPolicy, remaining: () => 15 - count }
}
export async function pair(tasks) {
  const queue = tasks.slice()
  async function job() {
    while (queue.length) await queue.shift()()
  }
  await Promise.all([job(), job()])
}
