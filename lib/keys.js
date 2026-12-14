// Reads keys from .env each time it changes, so adding a key needs no restart. Keys never leave the server.
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const FILE = fileURLToPath(new URL('../.env', import.meta.url));
let seen = 0, values = {};
export function key(name) {
  try {
    const m = statSync(FILE).mtimeMs;
    if (m !== seen) {
      values = Object.fromEntries(readFileSync(FILE, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*["']?(.*?)["']?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
      seen = m;
    }
  } catch {}
  return values[name] || process.env[name] || '';
}
export const services = () => ({ sarvam: !!key('SARVAM_API_KEY'), gemini: !!key('GEMINI_API_KEY') });
