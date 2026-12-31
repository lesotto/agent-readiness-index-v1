import { scanSite } from './index.mjs'
import { replayTransport } from './replay.mjs'
import { categories } from './rubric.mjs'
const [category, domain, dir] = process.argv.slice(2)
if (!categories.includes(category) || !domain || !dir)
  throw Error('Usage: node scanner/second-read.mjs <category> <domain> <dir>')
const r = await scanSite(domain, { category, transport: replayTransport(dir) })
console.log(JSON.stringify(r))
