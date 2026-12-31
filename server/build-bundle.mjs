// Encrypts every data file with a key derived from the password, so the static site holds no readable reports.
// Output: <out>/ari-bundle.js (reports and results) and <out>/ari-files.js (the two CPG downloads), each an encrypted base64 string.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
import { PASSWORD, PBKDF2_ITERATIONS } from './config.mjs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(process.argv[2] || path.join(ROOT, 'web/dist'));
const DATA = path.join(ROOT, 'data');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]);
const data = {};
for (const f of walk(DATA).filter((f) => f.endsWith('.json') && !/\/_[a-z]/.test(f))) {
  const name = path.relative(DATA, f).replace(/\\/g, '/').replace(/\.json$/, '');
  try { data[name] = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.warn('skip (bad JSON):', name, e.message); }
}
const files = {};
const FILES = { 'cpg-brief.docx': ['/home/user/workspace/outputs/Forter_Agentic_Commerce_CPG_Brief.docx', 'Forter Agentic Commerce CPG Brief.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  'cpg-data-pack.xlsx': ['/home/user/workspace/outputs/Forter_Agentic_Commerce_CPG_Data_Pack.xlsx', 'Forter Agentic Commerce CPG Data Pack.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] };
for (const [k, [p, filename, type]] of Object.entries(FILES)) if (fs.existsSync(p)) files[k] = { filename, type, b64: fs.readFileSync(p).toString('base64') };

function seal(obj) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(PASSWORD, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify(obj)));
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);   // WebCrypto expects tag appended
  const head = Buffer.alloc(8); head.write('ARI1'); head.writeUInt32BE(PBKDF2_ITERATIONS, 4);
  return Buffer.concat([head, salt, iv, ct]);
}
fs.mkdirSync(out, { recursive: true });
const ship = (name, obj) => { const f = path.join(out, 'ari-' + name + '.js');
  fs.writeFileSync(f, '(window.__ARI_ENC__=window.__ARI_ENC__||{})[' + JSON.stringify(name) + ']="' + seal(obj).toString('base64') + '";\n'); return fs.statSync(f).size; };
const a = ship('bundle', { builtAt: new Date().toISOString(), data }), b = ship('files', { files });
console.log('bundle:', Object.keys(data).length, 'data files;', Object.keys(files).length, 'downloads ->', out, a, b);
