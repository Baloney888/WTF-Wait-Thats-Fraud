// Turns a sentence into a 384-number meaning vector. Runs fully on this machine.
import { pipeline, env } from '@huggingface/transformers';
import { fileURLToPath } from 'node:url';

env.cacheDir = fileURLToPath(new URL('../.cache/', import.meta.url));
export const MODEL = 'Xenova/multilingual-e5-small';
let pipe;

// Speech-to-text has no reliable case or punctuation, so train and run without them.
export const normalise = (t) =>
  t.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

export async function embed(texts) {
  pipe ??= await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  const out = [];
  for (let i = 0; i < texts.length; i += 32) {
    const batch = texts.slice(i, i + 32).map((t) => 'query: ' + normalise(t));
    out.push(...(await pipe(batch, { pooling: 'mean', normalize: true })).tolist());
  }
  return out;
}
