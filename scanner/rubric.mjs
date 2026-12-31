export const SCANNER_VERSION = '0.1.0'
export const NEWS = 'news-media'
export const categories = [
  'default',
  NEWS,
  'cpg',
  'car-retail',
  'events',
  'casinos-hospitality',
  'sweepstakes',
]
const per = (fn) => Object.fromEntries(categories.map((c) => [c, fn(c)]))
export const weights = per((c) => ({
  discover: 20,
  read: 30,
  act: c === NEWS ? 20 : 40,
  pay: c === NEWS ? 30 : 10,
}))
const checks = []
function add(layer, rows, scope = 'all') {
  for (const [id, value, label, test, why, fix] of rows) {
    const max = per((c) =>
      scope === 'all' || scope === c || (scope === 'commerce' && c !== NEWS)
        ? layer === 'act' && c === NEWS
          ? value / 2
          : value
        : 0,
    )
    checks.push({
      id,
      layer,
      label,
      test,
      why,
      max,
      categorySpecific: !['all', 'commerce'].includes(scope),
      fix,
    })
  }
}
add('discover', [
  [
    'robots',
    1,
    'Site access policy',
    'Look for a readable robots.txt file with agent groups.',
    'Agents can check the rules before reading.',
    'Publish robots.txt with rules for automated readers.',
  ],
  [
    'robots_ai_rules',
    1,
    'Named artificial intelligence (AI) readers',
    'Look for explicit rules naming any of 14 agent identities.',
    'A named policy distinguishes different uses.',
    'Name the readers you allow or restrict in robots.txt.',
  ],
  [
    'reader_access',
    4,
    'Reader access at the entry page',
    'Count which of six search and user assistants are allowed by robots.txt at this address, including wildcard rules.',
    'Blocking user-directed access can prevent a handoff. This is not a recommendation to permit training.',
    'Review search and user permissions separately from training permissions.',
  ],
  [
    'sitemap',
    2,
    'Site map',
    'Find a map declaration or a readable map index or page list.',
    'Agents can find pages beyond the main menu.',
    'List a current site map in robots.txt.',
  ],
  [
    'llms_txt',
    1,
    'Guide for language models',
    'Look for a heading and useful text in /llms.txt.',
    'A guide can point readers to maintained pages.',
    'Publish a short guide linking to the most useful public pages.',
  ],
  [
    'identity',
    2,
    'Site identity',
    'Find a named organization, business or website in structured page data.',
    'Names help distinguish similarly branded sites.',
    'Add the official name and type to your structured data.',
  ],
  [
    'same_as',
    1,
    'Official profiles',
    'Check for sameAs links on an identified business or website.',
    'Profiles help match a business across services.',
    'Connect the business record to its official profiles with sameAs.',
  ],
  [
    'title',
    2,
    'Page title and summary',
    'Check for a title and a description in page metadata.',
    'An agent needs a concise way to describe this page.',
    'Supply a unique title and a short page description.',
  ],
  [
    'og',
    1,
    'Share preview',
    'Look for an Open Graph title and image.',
    'A preview gives users context before opening a link.',
    'Set a share title and image in the page metadata.',
  ],
  [
    'canonical',
    1,
    'Preferred address',
    'Look for a canonical page link.',
    'A consistent address makes references less ambiguous.',
    'Publish the preferred address with a canonical link.',
  ],
  [
    'feed',
    1,
    'Syndication feed',
    'Look for a linked Really Simple Syndication (RSS) or Atom feed.',
    'A feed can announce new items without repeated full-page reads.',
    'Link to a public update feed from the page.',
  ],
  [
    'agent_card',
    1,
    'Agent directory',
    'Look for a named Agent2Agent card with skills or a nonempty AI catalog with recognizable entries.',
    'A directory describes the services available to an assistant.',
    'If you operate a public agent, publish its card or catalog entry.',
  ],
])
add(
  'discover',
  [
    [
      'news_sitemap',
      2,
      'News site map',
      'Look for news entries or a news map reference in the policy or first map.',
      'A news map helps readers locate current stories.',
      'Publish and reference a news site map.',
    ],
  ],
  NEWS,
)
add(
  'discover',
  [
    [
      'inner_link',
      2,
      'Detail page route',
      'Find a same-site link matching a detail page for this category.',
      'Direct links reduce reliance on menus that require scripts.',
      'Link directly to item or service pages in the initial page.',
    ],
  ],
  'commerce',
)
add('read', [
  [
    'page',
    4,
    'Readable entry page',
    'Require a public page instead of an error or access challenge.',
    'A challenge is not evidence about the page behind it.',
    'Review how permitted readers receive the public page.',
  ],
  [
    'server_text',
    4,
    'Text without scripts',
    'Count initial body words after removing scripts, styles and explicitly hidden elements. Award one point at 20, 60, 120 and 200 words.',
    'Some readers cannot run page scripts.',
    'Include useful page text in the original response, not just after scripts run.',
  ],
  [
    'headings',
    2,
    'Heading structure',
    'Look for a main heading and at least one subheading.',
    'Headings separate principal content from supporting sections.',
    'Use a main heading followed by descriptive subheadings.',
  ],
  [
    'image_alt',
    2,
    'Image alternatives',
    'Check the share of images with an alt attribute, including empty decorative alternatives.',
    'Text alternatives allow nonvisual use. Presence does not prove quality.',
    'Add meaningful text for informative images and empty alternatives for decorations.',
  ],
  [
    'lang',
    1,
    'Language',
    'Look for a document language tag.',
    'Language guides pronunciation and translation.',
    'Mark the language on the document root.',
  ],
  [
    'response',
    1,
    'Response time',
    'Check whether the entry request finished within three seconds from this scanner.',
    'Long waits can interrupt a task.',
    'Check response times from your audience’s locations before optimizing delivery.',
  ],
  [
    'weight',
    1,
    'Page size',
    'Check whether the decoded entry document is at most one million bytes, excluding linked assets.',
    'Large responses consume reading budgets.',
    'Reduce unnecessary inline scripts and duplicate data.',
  ],
  [
    'markdown',
    1,
    'Plain Markdown version',
    'Check a Markdown response, a declared alternative or a substantial /llms-full.txt guide.',
    'A plain copy can reduce formatting overhead.',
    'Offer a linked Markdown version or a maintained full-text guide.',
  ],
  [
    'detail',
    2,
    'Readable detail page',
    'Check for at least 20 initial words or a matching structured record on a sampled detail page.',
    'A visible link alone cannot answer detailed questions.',
    'Provide readable detail pages and link them directly.',
  ],
])
const topics = {
  default: [
    ['item_schema', 'Main item', 'a product, article, event or service record'],
    ['item_name', 'Item name', 'a name or headline'],
    ['item_detail', 'Description', 'a description'],
    ['item_url', 'Item address', 'an address or identifier'],
  ],
  'news-media': [
    ['newsarticle_schema', 'News story', 'an article record, favoring NewsArticle'],
    ['news_byline', 'Story attribution', 'author, publication date and publisher on one story'],
    [
      'paywall_markup',
      'Access labels',
      'an access flag and, for restricted stories, a marked paid section',
    ],
    ['story_title', 'Story identification', 'a headline and image on one story'],
  ],
  cpg: [
    ['product_schema', 'Product', 'a Product record'],
    ['product_offer', 'Priced offer', 'an offer with a price and currency'],
    ['gtin', 'Product identifier', 'a Global Trade Item Number (GTIN) of a standard length'],
    ['reviews', 'Product reviews', 'review or rating data'],
  ],
  'car-retail': [
    ['vehicle_schema', 'Vehicle', 'a Vehicle or Car record'],
    ['vin', 'Vehicle identifier', 'a 17-character vehicle identification number (VIN)'],
    ['vehicle_price', 'Vehicle offer', 'an offer with price and currency'],
    ['mileage', 'Mileage', 'an odometer reading'],
  ],
  events: [
    ['event_schema', 'Event', 'an event record'],
    ['event_date', 'Event time', 'a start date'],
    ['event_location', 'Venue', 'a location'],
    ['event_offer', 'Ticket availability', 'an offer with an availability label'],
  ],
  'casinos-hospitality': [
    ['venue_schema', 'Property', 'a lodging, casino or restaurant record'],
    ['venue_address', 'Property address', 'a street or postal address'],
    ['amenities', 'Amenities', 'listed amenities or cuisines'],
    ['price_range', 'Price indication', 'a price range or priced offer'],
  ],
  sweepstakes: [
    ['rules', 'Official rules', 'a reference to official or sweepstakes rules'],
    ['age', 'Minimum age', 'an explicit age notice'],
    ['regions', 'Geographic eligibility', 'a reference to location restrictions or eligible places'],
    ['free_entry', 'Free entry', 'a no-purchase or alternative entry notice'],
  ],
}
for (const [category, items] of Object.entries(topics)) {
  add(
    'read',
    items.map(([id, label, what]) => [
      id,
      3,
      label,
      'Look for ' +
        what +
        (category === 'sweepstakes' ? ' in page text or links.' : ' in linked data on either page.'),
      'Readers need this information to compare options without guessing.',
      'Make ' +
        what +
        ' explicit in ' +
        (category === 'sweepstakes'
          ? 'public eligibility information.'
          : 'the structured record on the detail page.'),
    ]),
    category,
  )
}
add('act', [
  [
    'mcp',
    4,
    'Published tool server',
    'Look for Model Context Protocol (MCP) server links or records in public metadata.',
    'An explicit interface can guide an assistant to supported tools.',
    'If a tool server is available, publish its card in the AI catalog.',
  ],
  [
    'webmcp',
    2,
    'Browser tools',
    'Look for inline registration of Web Model Context Protocol tools or a declarative tool form.',
    'Registered actions help tools avoid guessing where to click.',
    'Describe supported browser actions in the page, keeping sensitive steps subject to consent.',
  ],
  [
    'api_docs',
    4,
    'Developer instructions',
    'Look for links to application programming interface (API) documentation or OpenAPI definitions.',
    'A documented interface defines supported requests.',
    'Link to current developer instructions or an interface description.',
  ],
  [
    'openid',
    2,
    'Sign-in metadata',
    'Look for public OpenID Connect metadata with an issuer and authorization address.',
    'Documented sign-in helps an assistant route account tasks to the user.',
    'If delegated access is supported, publish or reference the provider’s sign-in metadata.',
  ],
  [
    'search_action',
    2,
    'Structured search',
    'Look for a SearchAction record with a target.',
    'A defined search route can turn a question into a supported search.',
    'Describe the public search route and its query field.',
  ],
  [
    'forms',
    4,
    'Labelled inputs',
    'Count visible input fields associated with labels or accessibility names.',
    'Named controls clarify what information is needed.',
    'Associate labels with each input, including search and sign-up fields.',
  ],
  [
    'search',
    4,
    'Search route',
    'Look for a search field, form, link or structured search action.',
    'A search route lets an assistant narrow choices.',
    'Expose a clearly identified public search route.',
  ],
])
const actions = {
  default: [
    ['contact', 'Contact route'],
    ['help', 'Help route'],
    ['signup', 'Registration route'],
  ],
  'news-media': [
    ['subscribe', 'Subscription route'],
    ['newsletter', 'Newsletter route'],
    ['syndication', 'Feed or distribution route'],
  ],
  'car-retail': [
    ['inventory', 'Inventory search'],
    ['test_drive', 'Test drive or service booking'],
    ['dealer', 'Structured dealer identity'],
  ],
  cpg: [
    ['cart', 'Add to cart'],
    ['guest_checkout', 'Guest checkout'],
    ['buy', 'Shop or retailer route'],
  ],
  events: [
    ['tickets', 'Ticket or offer link'],
    ['calendar', 'Schedule or calendar route'],
    ['event_booking', 'Booking or purchase prompt'],
  ],
  'casinos-hospitality': [
    ['booking', 'Booking route'],
    ['reservation', 'Structured reservation action'],
    ['rooms', 'Room, dining or availability route'],
  ],
  sweepstakes: [
    ['redeem', 'Redemption information'],
    ['support', 'Support route'],
    ['responsible', 'Play limits or responsible play'],
  ],
}
for (const [category, items] of Object.entries(actions))
  add(
    'act',
    items.map(([id, label]) => [
      id,
      6,
      label,
      'Look for evidence of “' + label + '” in links, controls or relevant structured records.',
      'An explicit handoff can help a reader continue with the user’s consent.',
      'Where appropriate, expose a clearly labelled route or record for “' + label + '”.',
    ]),
    category,
  )
add(
  'pay',
  [
    [
      'ucp',
      2,
      'Universal Commerce Protocol (UCP)',
      'Look for a versioned business profile at /.well-known/ucp.',
      'A business profile describes supported commerce capabilities.',
      'If supported, publish a current business profile.',
    ],
    [
      'acp',
      1,
      'Agentic Commerce Protocol (ACP)',
      'Look for a protocol declaration at the proposed /.well-known/acp.json location.',
      'A declaration can guide an assistant to checkout documentation.',
      'If supported, document the checkout protocol and its versions.',
    ],
    [
      'ap2',
      1,
      'Agent Payments Protocol (AP2)',
      'Check an agent card for a payment extension.',
      'An extension can describe how delegated payments are authorized.',
      'If supported, list the payment extension on your agent card.',
    ],
    [
      'x402',
      1,
      'x402 payment request',
      'Look for a payment-required response with an x402 payment header.',
      'A machine-readable price can explain the next step.',
      'If supported, publish payment requirements on paid resources.',
    ],
    [
      'mpp',
      1,
      'Machine Payments Protocol (MPP)',
      'Look for a payment-required response with a Payment authentication challenge.',
      'A challenge can describe accepted payment terms.',
      'If supported, describe payment options on paid resources.',
    ],
    [
      'methods',
      4,
      'Accepted payments',
      'Look for paymentAccepted, acceptedPaymentMethod or paymentMethod in structured data.',
      'Readers can check whether an available payment option fits.',
      'State permitted payment methods in the relevant business or offer record.',
    ],
  ],
  'commerce',
)
add(
  'pay',
  [
    [
      'rsl_license',
      6,
      'Really Simple Licensing (RSL)',
      'Look for a License directive, a linked licensing file or an RSL document at /license.xml.',
      'A machine-readable license can state permission and price. A pointer is not a sale.',
      'Link to a public license that spells out permitted uses and payment terms.',
    ],
    [
      'tdmrep',
      4,
      'Text and Data Mining Reservation Protocol (TDMRep)',
      'Check metadata, headers and /.well-known/tdmrep.json for a reservation choice.',
      'A reservation expresses a rights decision, not permission for every use.',
      'State a reservation choice and link to your policy.',
    ],
    [
      'http402_paycrawl',
      4,
      'Payment required',
      'Look for web response code 402 or a reader price header.',
      'A payment request can direct an agent to paid access.',
      'If charging for access, document a payment route and how to obtain permission.',
    ],
    [
      'tollbit',
      3,
      'TollBit reference',
      'Look for a TollBit address, policy marker or response header.',
      'A provider reference can identify a possible licensing channel.',
      'If you use TollBit, publish a clear link to its licensing route.',
    ],
    [
      'c2pa',
      3,
      'Content credentials',
      'Look for Coalition for Content Provenance and Authenticity (C2PA) references in metadata, links or headers.',
      'A reference can lead to origin information but does not verify a signature or prove use.',
      'If you sign content, expose a discoverable manifest reference.',
    ],
    [
      'license_terms',
      4,
      'Rights and permissions',
      'Look for a public link to reuse, copyright, permissions or licensing terms.',
      'A reader needs a place to request rights.',
      'Provide a clear link to reuse terms and a licensing contact.',
    ],
    [
      'ai_terms',
      3,
      'AI usage terms',
      'Look for an AI policy link or a recognizable /ai.txt policy.',
      'Specific terms can distinguish training from answering questions.',
      'Publish separate terms for training, retrieval and reuse.',
    ],
    [
      'noai',
      1,
      'AI restriction notice',
      'Look for noai or noimageai in page directives.',
      'A notice signals a preference, not proof of enforcement.',
      'If restricting AI use, state the restriction in machine-readable terms.',
    ],
    [
      'rights_contact',
      2,
      'Licensing handoff',
      'Look for a link to request rights, buy reprints or license content.',
      'An explicit contact or order route connects policy to a possible sale.',
      'Link directly to a rights request or reprints service.',
    ],
  ],
  NEWS,
)
export const methodology = {
  version: SCANNER_VERSION,
  scannerVersion: SCANNER_VERSION,
  checks,
  weights,
  twoReads: {
    first: 'Our scanner identifies itself and requests public pages. A live scan uses only this method. A maintenance notice, repeated placeholder or verification page does not count as a readable home page.',
    second: 'For the saved comparison, when our scanner could not read a site, we requested the public pages through a commercial artificial intelligence assistant’s page-fetching service. A successful second read is labelled. We kept the original result separately and counted each site once.',
    scoring: 'The second service may include text produced by JavaScript and does not supply original response headers. We cannot compare text without scripts, original response time or page size. Header-only tests and checks requiring files not supplied are also excluded. A tool server reference is not a tested connection. We do not invoke tools.',
    notTested: 'A check marked na means not tested. It adds neither points nor possible points. Divide points earned by points tested, multiply by 100 and round to the nearest whole number. Results from different reading methods are not directly comparable.',
    averages: 'The readable average includes successful reads by either method. The all-scored average also includes partial scores from public files when the home page was refused and the second read was refused or unavailable. Sites with no score are excluded from both averages. A refusal does not establish how an approved assistant would be treated.',
  },
  limits: [
    'Scores describe public signals at the time of one scan. They do not measure sales, legal compliance or what a particular assistant can do. Not every signal suits every business.',
    'The scanner identifies itself and makes at most 15 public requests per attempt including redirects. It samples an entry page and at most one likely detail page. It never signs in, invokes tools, submits forms or pays. Unreachable entries get one later retry with a 20-second entry timeout.',
    'The scanner reads up to 8 megabytes of each page, 512 kilobytes of robots.txt and 1 megabyte of other files. A partial response is tested on the available portion. The size check awards a point for a document of at most 1 megabyte.',
    'The saved comparison uses one observation per site. When a repeat was refused and a usable earlier record was available, we kept its original timestamp and flagged the refusal. The first pass read up to 3 megabytes of each page and 450 kilobytes of most other files. Verification pages never count as readable.',
    'Each category totals 100 points. A clear match earns full credit. Partial credit reflects covered fields, allowed readers or counted words; a generic Article earns two of three story points. On direct reads, missing or unverified signals earn zero.',
    'A labelled second read uses supplied pages from a commercial assistant service. Pages may include script-generated content. Static word count, original speed and size, unavailable header tests and unsupplied file checks are not graded. The score is 100 times points earned divided by points tested, rounded to the nearest whole number. Compare different reading methods with care.',
    'Grades: A from 90, B from 75, C from 60, D from 40, F below 40. A refusal earns partial credit only for signals still available, not page content. Unreachable and invalid pages have no score. Readable averages exclude refused homepages.',
    'No page scripts run. Initial text is a word count, not a percentage of a rendered page. Structured records are sampled from embedded JavaScript Object Notation for Linked Data (JSON-LD), not all possible formats.',
    'Access rules refer to the sampled entry address. Actual readers may receive different responses. Missing or unreadable policies are not evidence of permission. Open means no tested reader was denied by the observed rules.',
    'Network intermediaries, location, timeouts, size limits, redirects and the request budget may hide signals. See each result for request outcomes. Payment markers and provider names are not proof of integration or collection.',
    'Training restrictions do not lower reader access points. A licensing signal can communicate a restriction rather than permission. No credentials, rights or provenance claims are verified.',
  ],
  sources: [
    ['Agent2Agent discovery', 'https://a2a-protocol.org/latest/topics/agent-discovery/'],
    [
      'Model Context Protocol server cards',
      'https://modelcontextprotocol.io/seps/2127-mcp-server-cards',
    ],
    ['Universal Commerce Protocol', 'https://ucp.dev/2026-04-08/specification/overview/'],
    [
      'Agentic Commerce Protocol discovery proposal',
      'https://github.com/agentic-commerce-protocol/agentic-commerce-protocol/blob/main/rfcs/rfc.discovery.md',
    ],
    ['Agent Payments Protocol', 'https://agentpaymentsprotocol.info/specification/discovery/'],
    ['x402 headers', 'https://docs.x402.org/core-concepts/http-402'],
    ['Machine Payments Protocol', 'https://mpp.dev/AGENTS.md'],
    ['Really Simple Licensing', 'https://rslstandard.org/rsl'],
    [
      'Text and Data Mining Reservation Protocol',
      'https://www.w3.org/community/reports/tdmrep/CG-FINAL-tdmrep-20240510/',
    ],
  ].map(([name, url]) => ({ name, url })),
}
for (const c of categories)
  for (const [layer, max] of Object.entries(weights[c])) {
    if (checks.filter((x) => x.layer === layer).reduce((n, x) => n + x.max[c], 0) !== max)
      throw Error('Invalid total ' + c + ' ' + layer)
  }
