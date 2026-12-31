// Shared settings for the server and the bundle builder.
// The password is never committed: set ARI_PASSWORD in the environment or in server/.env (ignored by git).
import fs from 'node:fs'; import path from 'node:path';
const envFile = path.join(path.dirname(new URL(import.meta.url).pathname), '.env');
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}
if (!process.env.ARI_PASSWORD) { console.error('Set ARI_PASSWORD (environment or server/.env).'); process.exit(1); }
export const PASSWORD = process.env.ARI_PASSWORD;
export const PBKDF2_ITERATIONS = 150000;
export const PORT = Number(process.env.PORT || 8787);
export const CATEGORIES = ['news-media', 'car-retail', 'cpg', 'events', 'casinos-hospitality', 'sweepstakes'];
