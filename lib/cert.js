// A local certificate, made on this laptop and kept in .cache. Phones show a warning the first time.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import selfsigned from 'selfsigned';

const DIR = fileURLToPath(new URL('../.cache/', import.meta.url)), FILE = DIR + 'cert.json';
const DAYS = 60;

export async function certificate(ips) {
  if (existsSync(FILE)) {
    const saved = JSON.parse(readFileSync(FILE, 'utf8'));
    if (Date.now() - saved.made < (DAYS - 5) * 864e5 && ips.every((ip) => saved.ips.includes(ip))) return saved;
  }
  const altNames = [{ type: 2, value: 'localhost' }, ...ips.map((ip) => ({ type: 7, ip }))];
  const now = new Date();
  const pem = await selfsigned.generate([{ name: 'commonName', value: 'WTF: Wait, That\'s Fraud' }], {
    days: DAYS, notBeforeDate: new Date(now - 864e5), notAfterDate: new Date(+now + DAYS * 864e5), keySize: 2048, algorithm: 'sha256',
    extensions: [{ name: 'basicConstraints', cA: false }, { name: 'extKeyUsage', serverAuth: true }, { name: 'subjectAltName', altNames }],
  });
  const made = { key: pem.private, cert: pem.cert, ips, made: Date.now() };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(made));
  return made;
}
