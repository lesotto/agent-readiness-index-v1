import { methodology, NEWS } from './rubric.mjs'
import { types, list, isType, has } from './page.mjs'
const rx = {
  'news-media': /Article$|LiveBlogPosting$/i,
  cpg: /^Product(Group|Model)?$/i,
  'car-retail': /^(Vehicle|Car|MotorizedBicycle|Motorcycle|BusOrCoach)$/i,
  events: /Event$/i,
  'casinos-hospitality':
    /^(Casino|Restaurant|Hotel|HotelRoom|LodgingBusiness|Resort|Motel|Accommodation|VacationRental|BedAndBreakfast)$/i,
  sweepstakes: /^(WebPage|Article)$/i,
  default: /^(Product|Service|Article|Event|NewsArticle)$/i,
}
const wordCount = (x) => x.split(/\s+/).length
const validText = (x) =>
  x.length > 40 &&
  !/<(?:!doctype|html|body|script)\b|^.{0,20}(?:404|forbidden|not found)\b/im.test(x.slice(0, 3000))
const pretty = (r) => r?.reason || 'Response ' + r?.status
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0)
export function evaluate(result, f) {
  const { category: c, signals: s } = result
  const {
    p,
    inner: q,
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
    doc,
  } = f
  const pages = [q, p].filter(Boolean)
  const records = pages.flatMap((x) => x.records)
  const allLinks = pages.flatMap((x) => x.links)
  const links = allLinks
    .filter((l) => l.anchor)
    .map((l) => l.text + ' ' + l.href)
    .join('\n')
  const controls = links + '\n' + pages.map((x) => x.buttons).join('\n')
  const text = pages.map((x) => x.text).join('\n')
  const headers = Object.values(files)
    .map((x) =>
      Object.entries(x.h)
        .map(([k, v]) => k + ': ' + v)
        .join('\n'),
    )
    .join('\n')
  const meta = pages
    .map((x) =>
      Object.entries(x.meta)
        .map(([k, v]) => k + ': ' + v)
        .join('\n'),
    )
    .join('\n')
  const hints =
    meta + '\n' + headers + '\n' + allLinks.map((l) => l.rel + ' ' + l.type + ' ' + l.href).join('\n')
  const card = doc('card'),
    catalog = doc('catalog')
  const catalogText = catalog ? body('catalog') : ''
  const isCard = !!(card?.name && Array.isArray(card.skills))
  const isCatalog = !!(
    catalogText && /"(?:entries|resources|servers|artifacts|items)"\s*:\s*\[\s*\{/i.test(catalogText)
  )
  const observations = {}
  function test(id, condition, yes, no) {
    const fraction = typeof condition === 'number' ? condition : condition ? 1 : 0
    observations[id] = { fraction, evidence: (fraction ? yes : no) || 'Not found in the sampled pages' }
  }
  function marker(id, pattern, haystack, yes) {
    const m = pattern.exec(haystack)
    test(id, m, yes || 'Found “' + m?.[0]?.slice(0, 70) + '” in the sample')
  }
  function miss(k) {
    const labels = {
      robots: 'No agent rules in /robots.txt',
      sitemap: 'No usable site map',
      llms: 'No guide found at /llms.txt',
      card: 'No agent card',
      catalog: 'No AI catalog',
      full: 'No full guide at /llms-full.txt',
      openid: 'No OpenID sign-in metadata',
      rsl: 'No License line in robots.txt or recognized license at /license.xml',
      tdm: 'No reservation in headers, page metadata or /.well-known/tdmrep.json',
      ai: 'No AI policy link or recognizable /ai.txt',
      ucp: 'No versioned commerce profile at /.well-known/ucp',
      acp: 'No commerce declaration at /.well-known/acp.json',
    }
    return (
      labels[k] + (!files[k] ? ' (not requested)' : files[k].ok ? '' : ' (' + pretty(files[k]) + ')')
    )
  }
  s.structuredData = [
    ...new Set(records.flatMap(types).filter((t) => /^[a-z][a-z0-9_-]{0,60}$/i.test(t))),
  ].slice(0, 80)
  s.detailUrl = q?.url || null
  s.detailTextWords = q?.words ?? null
  s.llmsTxt = validText(body('llms')) && /^#\s+\S/m.test(body('llms'))
  const altMd = p.links.some(
    (l) => /text\/markdown/i.test(l.type) || (/\balternate\b/i.test(l.rel) && /\.md$/i.test(l.href)),
  )
  const negotiated =
    /^text\/markdown/i.test(files.markdown?.h['content-type'] || '') && validText(body('markdown'))
  const full = validText(body('full')) && wordCount(body('full')) > 100
  s.markdown = altMd || negotiated || full
  const feed = allLinks.some(
    (l) =>
      /(?:rss|atom)\+xml/i.test(l.type) ||
      /(?:^|\/)(?:rss|atom|feed)(?:[./?#]|$)|\.(?:rss|atom)$/i.test(l.href),
  )
  const identity = records.filter(
    (r) =>
      isType(
        r,
        /Organization$|^(WebSite|LocalBusiness|Corporation|AutoDealer|Hotel|Resort|Restaurant|Casino|Brand|Store|OnlineStore)$/i,
      ) && has(r.name),
  )
  test('robots', named.length > 0, named.length + ' agent entries in robots.txt', miss('robots'))
  test(
    'robots_ai_rules',
    explicit.length > 0,
    'Named: ' + explicit.join(', '),
    named.length ? 'None of 14 sampled identities named' : miss('robots'),
  )
  const access = named.length ? (6 - readers.length) / 6 : 0
  const accessNote = named.length
    ? 6 -
      readers.length +
      ' of 6 reader identities allowed here' +
      (readers.length ? '; excluded: ' + readers.join(', ') : '')
    : 'No usable policy to evaluate'
  test('reader_access', access, accessNote, accessNote)
  test(
    'sitemap',
    map || maps.length,
    map ? 'Page list or map index returned' : maps.length + ' map references in robots.txt',
    miss('sitemap'),
  )
  test(
    'news_sitemap',
    /<news:news\b|xmlns:news=|(?:sitemap[^\s<>]{0,90}news|news[^\s<>]{0,90}sitemap)/i.test(
      map + '\n' + maps.join('\n'),
    ),
    'News map reference or news entries found',
    'No news map identified in the sampled maps',
  )
  test('llms_txt', s.llmsTxt, 'Guide with a heading at /llms.txt', miss('llms'))
  test('identity', identity.length > 0, 'Named ' + types(identity[0]).join(', '))
  test(
    'same_as',
    identity.some((r) => list(r.sameAs).some((t) => typeof t === 'string' && /^https?:\/\//.test(t))),
    'Official profile reference in a named record',
  )
  test(
    'title',
    (Number(!!p.title) + Number(!!p.meta.description)) / 2,
    [
      p.title ? 'Title present' : 'Missing title',
      p.meta.description ? 'summary present' : 'missing summary',
    ].join('; '),
    'No title or page summary',
  )
  test('og', p.meta['og:title'] && p.meta['og:image'], 'Preview title and image present')
  test(
    'canonical',
    p.links.some((l) => /\bcanonical\b/i.test(l.rel)),
    'Preferred page link found',
  )
  test('feed', feed, 'Feed link or feed type found')
  test(
    'agent_card',
    isCard || isCatalog,
    isCard ? 'Agent card lists skills' : 'Catalog lists services',
    miss('card') + '; catalog: ' + miss('catalog'),
  )
  test(
    'inner_link',
    detail,
    'Candidate: ' + (detail || '').split('?')[0].slice(0, 150),
    'No category detail link found',
  )
  test('page', true, 'Web response ' + entry.status + ' without a recognized challenge')
  const words = p.words + ' initial body words' + (entry.truncated ? '; read first 8 megabytes' : '')
  test('server_text', [20, 60, 120, 200].filter((n) => p.words >= n).length / 4, words, words)
  const head =
    (p.heading ? 'Main heading' : 'No main heading') + (p.sub ? ' and subheading' : ' and no subheading')
  test('headings', (+p.heading + +p.sub) / 2, head, head)
  const images = p.images
    ? p.alt + ' of ' + p.images + ' images have an alt attribute'
    : 'No images to assess'
  test('image_alt', p.images ? p.alt / p.images : 0, images, images)
  test('lang', p.language, 'Language marked: ' + String(p.language).slice(0, 24))
  const ms = entry.ms + ' milliseconds including redirects'
  test('response', entry.ms <= 3000, ms, ms)
  const size = Buffer.byteLength(entry.body),
    bytes = (entry.truncated ? 'Over ' : '') + size.toLocaleString('en-US') + ' bytes'
  test('weight', size <= 1e6, bytes, bytes)
  test(
    'markdown',
    s.markdown,
    altMd
      ? 'Alternative marked as Markdown'
      : negotiated
        ? 'Markdown returned on request'
        : 'Full text guide found',
    'No alternative or Markdown response; full guide: ' + miss('full'),
  )
  const items = records.filter((x) => isType(x, rx[c]))
  test(
    'detail',
    q && (q.words >= 20 || q.records.some((r) => isType(r, rx[c]))),
    q?.words + ' initial words on the sampled page',
    q
      ? 'Only ' + q.words + ' initial words'
      : detail
        ? files.detail?.reason || 'No distinct detail page returned'
        : 'No candidate page to read',
  )
  const field = (id, fn, yes) =>
    test(
      id,
      items.some(fn),
      yes,
      items.length
        ? 'Field absent from sampled category records'
        : 'No matching structured record found',
    )
  const offers = (x) => list(x.offers)
  const priced = (x) =>
    offers(x).some(
      (o) =>
        has(o?.price ?? o?.lowPrice ?? o?.priceSpecification?.price) &&
        has(o?.priceCurrency ?? o?.priceSpecification?.priceCurrency),
    )
  const schemaId = {
    cpg: 'product_schema',
    'car-retail': 'vehicle_schema',
    events: 'event_schema',
    'casinos-hospitality': 'venue_schema',
    default: 'item_schema',
  }[c]
  if (schemaId)
    test(schemaId, items.length > 0, items.length + ' matching records: ' + types(items[0]).join(', '))
  field('item_name', (x) => has(x.name || x.headline), 'Name or headline present')
  field('item_detail', (x) => has(x.description), 'Description present')
  field('item_url', (x) => has(x.url || x['@id']), 'Address or identifier present')
  field('product_offer', priced, 'Product offer includes price and currency')
  field(
    'gtin',
    (x) =>
      Object.keys(x).some(
        (k) => /^gtin(?:8|12|13|14)?$/i.test(k) && /^(?:\d{8}|\d{12,14})$/.test(String(x[k])),
      ),
    'Standard-length product number found',
  )
  field('reviews', (x) => has(x.review) || has(x.aggregateRating), 'Review or aggregate rating present')
  field(
    'vin',
    (x) => /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(x.vehicleIdentificationNumber)),
    '17-character identifier found',
  )
  field('vehicle_price', priced, 'Vehicle offer includes price and currency')
  field('mileage', (x) => has(x.mileageFromOdometer), 'Odometer reading found')
  field('event_date', (x) => has(x.startDate), 'Start date present')
  field('event_location', (x) => has(x.location), 'Event location present')
  field(
    'event_offer',
    (x) => offers(x).some((o) => has(o?.availability)),
    'Availability marked on an offer',
  )
  field('venue_address', (x) => has(x.address), 'Address field present')
  field(
    'amenities',
    (x) => has(x.amenityFeature) || has(x.servesCuisine),
    'Amenities or cuisines listed',
  )
  field('price_range', (x) => has(x.priceRange) || priced(x), 'Price indication found')
  marker('rules', /official[ -]rules|sweep(?:s|stakes)?[ -](?:rules|terms)/i, text + '\n' + links)
  marker('age', /\b(?:18|19|21)(?:\+|\s*(?:or older|years? (?:of age|old)))/i, text)
  marker(
    'regions',
    /(?:eligible|excluded|restricted|prohibited|permitted|available|void) (?:in |to )?(?:states|countries|territories|jurisdictions|residents)|void where prohibited|not available in|legal residents of/i,
    text,
  )
  marker(
    'free_entry',
    /no purchase (?:is )?(?:necessary|required)|alternative (?:method of )?entry|free method of entry/i,
    text,
  )
  if (c === NEWS) {
    const news = items.find((r) => isType(r, /NewsArticle$|LiveBlogPosting$/i))
    test(
      'newsarticle_schema',
      news ? 1 : items.length ? 2 / 3 : 0,
      'Found ' + types(news || items[0]).join(', '),
    )
    const byline =
      items
        .map((x) => ['author', 'datePublished', 'publisher'].filter((k) => has(x[k])))
        .sort((a, b) => b.length - a.length)[0] || []
    test('news_byline', byline.length / 3, 'Present: ' + byline.join(', '), 'No story attribution found')
    field('story_title', (x) => has(x.headline) && has(x.image), 'Headline and image on a story')
    const marked = items.filter((x) => /^(true|false)$/i.test(x.isAccessibleForFree))
    const restricted = marked.filter((x) => /^false$/i.test(x.isAccessibleForFree))
    const selector = restricted.some((x) =>
      list(x.hasPart).some((y) => y?.cssSelector && /^false$/i.test(y?.isAccessibleForFree)),
    )
    test(
      'paywall_markup',
      restricted.length ? (selector ? 1 : 1 / 3) : marked.length ? 1 : 0,
      restricted.length
        ? selector
          ? 'Paid section identified'
          : 'Restricted article without a marked paid section'
        : 'Story marked free',
      'No explicit story access flag',
    )
    s.paywall = restricted.length ? 'unknown' : marked.length ? 'none' : 'unknown'
    s.restrictedStory = restricted.length ? true : marked.length ? false : null
  }
  const mcp =
    /\b(?:mcp-server|modelcontextprotocol|mcp\.server|mcp-server-card)\b|\/mcp(?:\/server-card)?(?:["?#\s]|$)/i.test(
      hints + '\n' + catalogText,
    )
  s.mcp = mcp ? 'declared' : 'none'
  const declaredCard = headers.match(/^link:[^\n]*?<([^>\s]*\/mcp\/server-card)>/im)?.[1]
  test(
    'mcp',
    mcp,
    declaredCard
      ? 'Link header references ' + declaredCard + '; not invoked'
      : 'Public tool server reference; not invoked',
    'No tool server reference in sampled metadata',
  )
  test(
    'webmcp',
    pages.some((x) => x.webmcp),
    'Inline tool registration or tool form found',
  )
  marker(
    'api_docs',
    /\/(?:api-docs|developers?|openapi|swagger|docs\/api)(?:\b|\/)|\bapi (?:documentation|docs)\b|application\/vnd\.oai\.openapi/i,
    links + '\n' + hints,
  )
  const openid = doc('openid')
  test(
    'openid',
    openid?.issuer && openid.authorization_endpoint,
    'Issuer and authorization address declared',
    miss('openid'),
  )
  const search = records.some((x) => isType(x, /^SearchAction$/) && has(x.target))
  test('search_action', search, 'Search action with a target')
  const fields = pages.reduce((n, x) => n + x.fields, 0),
    labelled = pages.reduce((n, x) => n + x.labelled, 0)
  const labels = fields ? labelled + ' of ' + fields + ' fields labelled' : 'No eligible fields found'
  test('forms', fields ? labelled / fields : 0, labels, labels)
  test(
    'search',
    search || pages.some((x) => x.search) || /\bsearch\b/i.test(controls),
    'Search field, link or action found',
  )
  marker('contact', /contact|mailto:/i, links)
  marker('help', /\bhelp\b|support|faq/i, links)
  marker('signup', /register|sign[ -]?up|join now/i, controls)
  marker('subscribe', /subscrib(?:e|ing)|subscriptions?|join now|become a member/i, controls)
  marker('newsletter', /newsletter|email alerts|email updates/i, controls)
  test(
    'syndication',
    feed || /syndication|news feeds/i.test(links),
    feed ? 'Feed route found' : 'Syndication route found',
  )
  marker(
    'inventory',
    /inventory|used.cars|new.cars|search vehicles|shop vehicles|find a car|browse cars|vehicles for sale/i,
    controls,
  )
  marker(
    'test_drive',
    /test[ -]?drive|(?:book|schedule)[- ]?(?:a[- ])?service|service[- ]?(?:appointment|scheduler|booking)/i,
    controls,
  )
  test(
    'dealer',
    records.some((r) => isType(r, /^(AutoDealer|LocalBusiness)$/i) && r.name),
    'Named dealer or local business record',
  )
  marker('cart', /add (?:to )?(?:cart|bag|basket)|add-to-cart/i, controls)
  marker(
    'guest_checkout',
    /guest checkout|check ?out as (?:a )?guest|continue as guest/i,
    text + '\n' + controls,
  )
  marker(
    'buy',
    /\b(?:buy now|shop|where to buy|store locator|find (?:us|in store)|shop now)\b/i,
    controls,
  )
  test(
    'tickets',
    items.some((x) => offers(x).some((o) => o?.url)) || /tickets?|box office/i.test(links),
    'Ticket link or structured offer address',
  )
  marker('calendar', /calendar|schedule|upcoming events|event dates/i, controls)
  marker(
    'event_booking',
    /(?:get|find|buy|reserve|book|purchase|view|see|shop)[ -](?:your[ -])?tickets?|book now|register now/i,
    controls,
  )
  const reserve = records.some((r) => isType(r, /^(ReserveAction|BookAction)$/i) && r.target)
  test('reservation', reserve, 'Reservation action with a target')
  marker(
    'booking',
    /\bbook(?:ing)?(?:[- ](?:now|a room|a stay))?\b|reservations?|\breserve\b|check availability/i,
    controls,
  )
  marker('rooms', /\brooms?\b|suites?|dining|availability|restaurants?|accommodations/i, controls)
  marker('redeem', /redeem|redemption|prize requests/i, controls)
  marker('support', /support|help|contact|faq/i, controls)
  marker('responsible', /responsible|play limits|self[- ]exclusion|safer play|player safety/i, controls)
  const priceFiles = Object.values(files).filter(
    (x) =>
      x.status === 402 ||
      Object.keys(x.h).some((k) =>
        /^(crawler-price|crawler-charged|cf-crawler-price|payment-required)$/i.test(k),
      ),
  )
  s.paidLane = priceFiles.length > 0
  if (c === NEWS) {
    const rslDoc = /<rsl\b[^>]*rslstandard\.org\/rsl/i.test(body('rsl'))
    const rslLink =
      /^\s*license:\s*\S+/im.test(rules) ||
      allLinks.some(
        (l) => /\blicense\b/i.test(l.rel) && /\.xml|rslstandard/i.test(l.href + ' ' + l.type),
      ) ||
      /^link:.*license\.xml/im.test(headers)
    test(
      'rsl_license',
      rslDoc || rslLink,
      rslDoc ? 'Licensing document returned' : 'License pointer only; terms not verified',
      miss('rsl'),
    )
    const reservation = (headers + '\n' + meta).match(/^tdm-reservation:\s*([01])\b/im)
    const tdm = doc('tdm') && /"tdm-reservation"\s*:\s*"?[01]/i.test(body('tdm'))
    test(
      'tdmrep',
      reservation || tdm,
      reservation ? 'Reservation flag: ' + reservation[1] : 'Policy contains a reservation flag',
      miss('tdm'),
    )
    const evidence = priceFiles
      .map((x) => {
        const names = Object.keys(x.h).filter((k) =>
          /price|charged|tollbit|payment-required|www-authenticate|location|^link$/i.test(k),
        )
        const target = x.body.match(/href=["'](https:\/\/app\.tollbit\.com)\/?["']/i)?.[1]
        return (
          'Response ' +
          x.status +
          ' at ' +
          x.url.split('?')[0] +
          (names.length ? '; headers: ' + names.join(', ') : '') +
          (target ? '; account link in response body: ' + target : '')
        )
      })
      .join('; ')
    test('http402_paycrawl', s.paidLane, evidence, 'No payment request observed')
    const toll = Object.values(files)
      .flatMap((x) => Object.keys(x.h))
      .filter((k) => /tollbit/i.test(k))
    const paidText = priceFiles.map((x) => x.body.slice(0, 25000)).join('\n')
    marker(
      'tollbit',
      /\btollbit(?:\.com|\.ai|[-.][a-z]+|:|\s+token)|^tollbit\b/im,
      rules + '\n' + hints + '\n' + paidText,
      /valid TollBit Token/i.test(paidText)
        ? 'The payment response requires a valid TollBit token. No payment attempted.'
        : toll.length
          ? 'Headers: ' + [...new Set(toll)].join(', ')
          : 'TollBit reference in public policy or metadata; no payment verified',
    )
    marker(
      'c2pa',
      /\bc2pa\b|contentcredentials\.org|content-credentials/i,
      hints,
      'Content credentials reference; signature not checked',
    )
    marker(
      'license_terms',
      /licensing|permissions|copyright|reprints|republish|content[- ]licen[cs]e|syndication/i,
      links,
    )
    const aiFile =
      validText(body('ai')) &&
      /\b(?:allow|disallow|license|training|policy|user-agent|permissions|usage)\b/i.test(body('ai'))
    test(
      'ai_terms',
      aiFile ||
        /\bai[ -](?:policy|terms|usage|licensing|permissions|guidelines)|artificial.intelligence.policy/i.test(
          links,
        ),
      aiFile ? 'AI policy file returned' : 'AI policy link found',
      miss('ai'),
    )
    marker(
      'noai',
      /^(?:[a-z-]*robots[a-z-]*|noai):[^\n]*(?:noai|noimageai)\b/im,
      meta + '\n' + headers,
      'AI restriction marker found',
    )
    marker(
      'rights_contact',
      /request[- ](?:rights|permission)|reprints|license (?:this|our|content)|content[- ]licensing|rightslink|licensing (?:contact|enquiries|inquiries)/i,
      links,
    )
  } else {
    test('ucp', doc('ucp')?.ucp?.version, 'Versioned business profile found', miss('ucp'))
    test('acp', doc('acp')?.protocol?.name === 'acp', 'Protocol name declared', miss('acp'))
    test(
      'ap2',
      isCard &&
        /\/ap2(?:\/|")|agentpaymentsprotocol\.info|\bap2\b/i.test(
          JSON.stringify(card?.capabilities?.extensions || []),
        ),
      'Agent card names a payment extension',
      'No payment extension identified',
    )
    test(
      'x402',
      Object.values(files).some((x) => x.status === 402 && x.h['payment-required']),
      'Payment-required header on a 402 response',
      'No matching payment response',
    )
    test(
      'mpp',
      Object.values(files).some(
        (x) => x.status === 402 && /\bPayment\s/i.test(x.h['www-authenticate'] || ''),
      ),
      'Payment challenge on a 402 response',
      'No matching payment challenge',
    )
    test(
      'methods',
      records.some(
        (x) => has(x.paymentAccepted) || has(x.acceptedPaymentMethod) || has(x.paymentMethod),
      ),
      'Payment method field present',
    )
  }
  const protocols = {
    rsl_license: 'RSL',
    tdmrep: 'TDMRep',
    http402_paycrawl: 'HTTP 402 or reader price',
    tollbit: 'TollBit',
    ucp: 'UCP',
    acp: 'ACP',
    ap2: 'AP2',
    x402: 'x402',
    mpp: 'MPP',
  }
  s.payProtocols = Object.keys(protocols)
    .filter((k) => observations[k]?.fraction)
    .map((k) => protocols[k])
  const replay = result.vantage === 'assistant-fetch'
  if (replay) s.mcpHandshake = 'not tested on second read'
  const requiredFiles = {
    robots: ['robots'],
    robots_ai_rules: ['robots'],
    reader_access: ['robots'],
    sitemap: ['sitemap'],
    news_sitemap: ['sitemap'],
    llms_txt: ['llms'],
    agent_card: ['card', 'catalog'],
    mcp: ['catalog'],
    openid: ['openid'],
    detail: detail ? ['detail'] : [],
    ucp: ['ucp'],
    acp: ['acp'],
    ap2: ['card'],
    rsl_license: ['rsl'],
    tdmrep: ['tdm'],
    ai_terms: ['ai'],
    markdown: ['full'],
  }
  for (const row of methodology.checks) {
    const { id, layer, label, categorySpecific, fix } = row,
      max = row.max[c]
    if (!max) continue
    let { fraction, evidence } = observations[id]
    if (replay) {
      let skip = ''
      if (id === 'server_text') skip = 'Not comparable: this read may include JavaScript-produced text.'
      else if (id === 'response' || id === 'weight')
        skip = 'Not tested on second read: original response time and document size are unavailable.'
      else if (!fraction && ['x402', 'mpp', 'http402_paycrawl'].includes(id))
        skip = 'Not tested on second read: original response headers are unavailable.'
      else if (!fraction && requiredFiles[id]?.some((k) => !files[k]?.status))
        skip = 'Not tested on second read: the required file was not supplied.'
      if (skip) {
        result.layers[layer].max -= max
        result.checks.push({
          id,
          layer,
          label,
          categorySpecific,
          status: 'na',
          max: 0,
          originalMax: max,
          points: 0,
          evidence: skip,
          fix: '',
        })
        continue
      }
      if (id === 'detail') evidence = evidence.replace('initial words', 'words in the supplied document')
      if (id === 'mcp') evidence += '; connection not tested on second read'
      if (id === 'page') evidence = 'Assistant service returned a page without a recognized challenge'
    }
    const limited = {
      llms_txt: 'llms',
      sitemap: 'sitemap',
      news_sitemap: 'sitemap',
      detail: 'detail',
      page: 'entry',
    }[id]
    if (files[limited]?.truncated)
      evidence +=
        '; read first ' + (['entry', 'detail'].includes(limited) ? '8 megabytes' : '1 megabyte')
    if (
      entry.blocked &&
      ![
        'robots',
        'robots_ai_rules',
        'reader_access',
        'sitemap',
        'llms_txt',
        'agent_card',
        'news_sitemap',
        'mcp',
        'openid',
        'markdown',
      ].includes(id) &&
      layer !== 'pay'
    ) {
      fraction = 0
      evidence =
        'Our identified request was refused (response ' +
        entry.status +
        '). An approved reader may receive a different page.'
    } else if (entry.blocked && !fraction && layer === 'pay') {
      evidence = 'Page refused (' + entry.status + '). ' + evidence
    }
    const points = fraction >= 1 ? max : Math.min(max - 1, Math.round(max * fraction))
    const status = fraction === 1 ? 'pass' : fraction > 0 ? 'warn' : 'fail'
    result.checks.push({
      id,
      layer,
      label,
      categorySpecific,
      status,
      max,
      points,
      evidence: evidence.slice(0, 220),
      fix: status === 'pass' ? '' : fix,
    })
    result.layers[layer].points += points
  }
  for (const layer of Object.values(result.layers)) layer.pct = pct(layer.points, layer.max)
  const earned = result.checks.reduce((n, x) => n + x.points, 0)
  const eligible = result.checks.reduce((n, x) => n + x.max, 0)
  if (replay) {
    result.eligibleMax = eligible
    result.earnedPoints = earned
  }
  const score = (result.score = pct(earned, eligible))
  result.grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F'
  result.blockers = result.checks
    .filter((x) => x.points < x.max)
    .map(({ id, label, max, points, fix }) => ({ id, label, lost: max - points, fix }))
    .sort((a, b) => b.lost - a.lost)
    .slice(0, 3)
}
