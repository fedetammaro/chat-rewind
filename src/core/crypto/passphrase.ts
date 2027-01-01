import type { Lang } from '../lang';
import { WORDS } from './wordlist';
import { WORDS_EN } from './wordlist-en';

const MIN_BITS = 50;
/** Only used to generate: a password opens its chat whatever the language is now. */
const LISTS: Record<Lang, readonly string[]> = { it: WORDS, en: WORDS_EN };

/** How many words a password needs to reach MIN_BITS, and never fewer than 4. */
export const passphraseWords = (lang: Lang): number => Math.max(4, Math.ceil(MIN_BITS / Math.log2(LISTS[lang].length)));

/** Uniform integer in [0, n) via rejection sampling (no modulo bias). */
export function randomIndex(
  n: number,
  rand: (buf: Uint32Array) => Uint32Array = (b) => crypto.getRandomValues(b as Uint32Array<ArrayBuffer>),
): number {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError(`invalid range: ${n}`);
  const limit = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(new ArrayBuffer(4));
  for (;;) {
    const v = rand(buf)[0] as number;
    if (v < limit) return v % n;
  }
}

export function generatePassphrase(lang: Lang = 'it'): string {
  const words = LISTS[lang];
  return Array.from({ length: passphraseWords(lang) }, () => words[randomIndex(words.length)]).join(' ');
}
