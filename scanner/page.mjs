import { load } from 'cheerio'
import { publicUrl } from './network.mjs'
export const json = (str) => {
  try {
    return JSON.parse(str)
  } catch {
    return null
  }
}
const clean = (str) => (str || '').replace(/\s+/g, ' ').trim()
export const list = (x) => (x == null ? [] : [].concat(x))
export const types = (x) =>
  list(x?.['@type'])
    .filter((t) => typeof t === 'string')
    .map((t) => t.split(/[/#]/).at(-1))
export const isType = (x, rx) => types(x).some((t) => rx.test(t))
export const has = (x) =>
  list(x).some((a) => a != null && (typeof a === 'object' ? Object.keys(a).length > 0 : a !== ''))
export function local(input, base) {
  try {
    if (!input || typeof input !== 'string') return
    const url = publicUrl(input, base)
    if (url.origin === new URL(base).origin) return url.href
  } catch {}
}
export function page(response) {
  const { body, url } = response
  const $ = load(body)
  const records = [],
    work = []
  $('script[type="application/ld+json" i]')
    .slice(0, 150)
    .each((i, node) => {
      work.push(json($(node).text().trim().replace(/;$/, '')))
    })
  for (let i = 0; i < work.length && i < 18000; i++) {
    const item = work[i]
    if (!item || typeof item !== 'object') continue
    if (!Array.isArray(item) && types(item).length) records.push(item)
    for (const v of Object.values(item))
      if (v && typeof v === 'object' && work.length < 18000) work.push(v)
  }
  const meta = {}
  $('meta').each((i, node) => {
    const key = node.attribs.name || node.attribs.property
    if (key && node.attribs.content) meta[key.toLowerCase()] = node.attribs.content.trim()
  })
  const links = []
  $('a[href],link[href]')
    .slice(0, 3500)
    .each((i, node) => {
      const a = node.attribs,
        href = a.href?.trim()
      if (!href || !/^(?:https?:|mailto:|[^:]+(?:$|\/))/i.test(href)) return
      links.push({
        href: href.slice(0, 2400),
        rel: a.rel || '',
        type: a.type || '',
        text: clean(a['aria-label'] || a.title || $(node).text()).slice(0, 180),
        anchor: node.name === 'a',
      })
    })
  const buttons = $('button,[role=button],input[type=submit]')
    .slice(0, 800)
    .toArray()
    .map((n) => clean($(n).text() || n.attribs['aria-label'] || n.attribs.value))
    .join('\n')
  const ids = new Set(
    $('label[for]')
      .toArray()
      .map((n) => n.attribs.for),
  )
  const fields = $(
    'input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=image]),select,textarea',
  ).toArray()
  const labelled = fields.filter(
    (n) =>
      n.attribs['aria-label'] ||
      n.attribs['aria-labelledby'] ||
      ids.has(n.attribs.id) ||
      $(n).closest('label').length,
  ).length
  const p = {
    url,
    meta,
    records,
    links,
    buttons,
    labelled,
    fields: fields.length,
    title: clean($('title').first().text()),
    language: $('html').attr('lang'),
    heading: !!clean($('h1').first().text()),
    sub: !!clean($('h2,h3').first().text()),
    images: $('img').length,
    alt: $('img[alt]').length,
    search: !!$('input[type=search],input[name=q],[role=search],form[action*="search" i]').length,
    webmcp:
      !!$('form[toolname][tooldescription]').length ||
      /modelContext\s*\.\s*(?:registerTool|provideContext)\s*\(/.test(body),
    shell: !!$('#root,#__next,#app,#__nuxt,[ng-app],app-root,script[src]').length,
  }
  $(
    'script,style,noscript,template,svg,iframe,[hidden],[aria-hidden=true],[style*="display:none" i],[style*="display: none" i]',
  ).remove()
  $('p,li,a,button,br,div,h1,h2,h3,h4,span,section,td').append(' ')
  p.text = clean($('body').text())
  p.words = p.text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length || 0
  return p
}
const detailPatterns = {
  'news-media': [
    /\/(?:articles?|story|stories|news|world|politics|business|sport|opinion|technology|uk|us|lifestyle|health|science|culture|entertainment|20\d\d|live)\//i,
    /\/20\d\d\/\d{1,2}\/|\/article[-/]\d+|\/articles\/[a-z0-9]{8,}|\/\d{6,}\/|\.html?$|-[0-9a-f]{7,}(?:\/|$)/i,
  ],
  cpg: [
    /\/(?:products?|shop|p|flavors?|item|dp|pd|food|store|collections?)\//i,
    /\/(?:products|product|p|dp|pd|item)\/[^/]+/i,
  ],
  'car-retail': [
    /used|new-|inventory|vehicle|cars|autos|models|for-sale|pre-owned/i,
    /\/(?:vehicledetail|vehicle|details|used|new)\/[^/]{10,}|[a-hj-npr-z0-9]{17}\b|\/car\/\d+/i,
  ],
  events: [
    /event|ticket|concert|festival|show|perform|tour|schedule|game|calendar/i,
    /\/(?:events?|tickets?|concerts?|shows?|e|games?)\/[^/]+|\/[^/]+-tickets?\/\d+/i,
  ],
  'casinos-hospitality': [
    /hotel|room|suites?|book|resort|reservation|stay|casino|dining|restaurant|accommodations/i,
    /\/(?:rooms?|hotels?|suites?|accommodations?|restaurants?)\/[^/]+/i,
  ],
  sweepstakes: [
    /terms|rules|eligibility|sweeps|how-to-play|faq|responsible/i,
    /official-rules|sweepstakes-rules|sweeps-rules|sweepstakes-terms/i,
  ],
  default: [
    /product|service|event|shop|news|article|about/i,
    /\/(?:products|events|services|articles)\/./i,
  ],
}
export function pickDetail(p, category, map = '') {
  const [likely, strong] = detailPatterns[category]
  let best = 0,
    selected
  function consider(raw, bonus) {
    const url = local(raw, p.url)
    if (!url || url === p.url) return
    const path = new URL(url).pathname
    if (
      category !== 'news-media' &&
      /\/(?:blog|stories|help|press|news|guides|media|about|articles|dining-guides|sitemap)(?:\/|$)/i.test(
        path,
      )
    )
      return
    if (
      category === 'news-media' &&
      /\/(?:video|videos|podcasts|audio|gallery|games)(?:\/|$)/i.test(path)
    )
      return
    if (category === 'events' && /box-office|ticketing|refund|policy|venue-info/i.test(path)) return
    if (
      path === '/' ||
      /\.(?:xml|pdf|png|gif|jpe?g|mp4|css|js|zip|gz|svg|webp)$|(?:^|\/)(?:cart|logout|login|account|checkout|unsubscribe|register|delete|add-to-cart|signout|signup|sign-in|contact|privacy|jobs|careers)(?:\/|$)/i.test(
        path,
      ) ||
      /[?&](?:action|add-to-cart|logout|buy|token|auth)=/i.test(url)
    )
      return
    let n = strong.test(path) ? 9 : likely.test(path) ? 3 : 0
    if (
      category === 'casinos-hospitality' &&
      /\/(?:room|stay|suites?|accommodation|hotel|reservation|book)/i.test(path)
    )
      n += 5
    if (category === 'sweepstakes' && /\/(?:rules|official|sweepstakes|terms)/i.test(path)) n += 6
    if (category === 'news-media' && (path.match(/-/g) || []).length >= 4) n += 6
    if (!n || (category === 'news-media' && n < 6)) return
    n += Math.min(3, (path.match(/-/g) || []).length) + bonus
    if (n > best) {
      best = n
      selected = url
    }
  }
  p.links.filter((l) => l.anchor).forEach((l) => consider(l.href, 1))
  for (const match of map.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]\s]{1,1700})/gi)) consider(match[1], 0)
  return selected
}
