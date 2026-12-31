// Agent Readiness Index: login and live-scan backend.
// Reports are served from a static encrypted bundle, so the site still works if this process is down.
import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { PASSWORD, PORT, CATEGORIES } from './config.mjs';

const SECRET = crypto.randomBytes(32);
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
let scanSite = null, scannerVersion = null, scannerError = null;
try {
  const mod = await import('../scanner/index.mjs');
  scanSite = mod.scanSite; scannerVersion = mod.SCANNER_VERSION || null;
} catch (e) { scannerError = String(e && e.message || e); }

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '8kb' }));

const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
};
const verify = (token) => {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const want = crypto.createHmac('sha256', SECRET).update(body).digest();
  const got = Buffer.from(mac || '', 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
};
const visitor = (req) => String(req.headers['x-visitor-id'] || req.ip || 'anon').slice(0, 80);

// Login attempts: 8 per 10 minutes per visitor.
const attempts = new Map();
const limited = (map, key, max, windowMs) => {
  const now = Date.now();
  const list = (map.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { map.set(key, list); return true; }
  list.push(now); map.set(key, list); return false;
};

app.get('/api/health', (req, res) => res.json({ ok: true, live: !!scanSite, scannerVersion }));

app.post('/api/login', (req, res) => {
  if (limited(attempts, visitor(req), 8, 10 * 60 * 1000)) return res.status(429).json({ ok: false, error: 'Too many attempts. Wait ten minutes.' });
  const given = Buffer.from(String(req.body && req.body.password || ''));
  const want = Buffer.from(PASSWORD);
  const ok = given.length === want.length && crypto.timingSafeEqual(given, want);
  if (!ok) return res.status(401).json({ ok: false, error: 'Wrong password.' });
  res.json({ ok: true, token: sign({ v: visitor(req), exp: Date.now() + TOKEN_TTL_MS }), live: !!scanSite });
});

const isPrivate = (ip) => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const s = ip.toLowerCase();
  return s === '::1' || s === '::' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe80') || s.startsWith('::ffff:');
};
async function cleanTarget(raw) {
  let s = String(raw || '').trim();
  if (!s) throw new Error('Enter a website address.');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { throw new Error('That does not look like a website address.'); }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error('Only public http and https addresses can be scanned.');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('Only standard web ports can be scanned.');
  const host = u.hostname;
  if (net.isIP(host) || !host.includes('.') || /(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(host)) throw new Error('Only public websites can be scanned.');
  let addrs; try { addrs = await dns.lookup(host, { all: true }); } catch { throw new Error('That website name could not be found.'); }
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('Only public websites can be scanned.');
  return u.origin + (u.pathname === '/' ? '/' : u.pathname);
}

const scans = new Map();      // rate limit: 12 scans per 10 minutes per visitor
const cache = new Map();      // url|category -> {at, result}; 15 minute cache keeps us polite to scanned sites
let running = 0;

app.post('/api/scan', async (req, res) => {
  const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!verify(auth)) return res.status(401).json({ ok: false, error: 'Sign in again.' });
  if (!scanSite) return res.status(503).json({ ok: false, error: 'Live scanning is not available right now.' });
  const category = CATEGORIES.includes(req.body && req.body.category) ? req.body.category : 'cpg';
  let url; try { url = await cleanTarget(req.body && req.body.url); } catch (e) { return res.status(400).json({ ok: false, error: e.message }); }
  const key = `${url}|${category}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return res.json({ ok: true, cached: true, result: hit.result });
  if (limited(scans, visitor(req), 12, 10 * 60 * 1000)) return res.status(429).json({ ok: false, error: 'Scan limit reached. Wait a few minutes.' });
  if (running >= 3) return res.status(429).json({ ok: false, error: 'Three scans are already running. Try again in a moment.' });
  running++;
  try {
    const result = await Promise.race([
      scanSite(url, { category }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('The scan took longer than 75 seconds.')), 75000)),
    ]);
    cache.set(key, { at: Date.now(), result });
    res.json({ ok: true, cached: false, result });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e && e.message || 'The scan failed.') });
  } finally { running--; }
});

app.use((req, res) => res.status(404).json({ ok: false, error: 'Not found' }));
app.listen(PORT, '0.0.0.0', () => console.log(`ARI server on ${PORT}; live scan ${scanSite ? 'ready' : 'unavailable: ' + scannerError}`));
