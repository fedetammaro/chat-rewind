import { WORDS } from './wordlist';

const MIN_BITS = 50;
const BITS_PER_WORD = Math.log2(WORDS.length);

export const PASSPHRASE_WORDS = Math.max(4, Math.ceil(MIN_BITS / BITS_PER_WORD));
export const PASSPHRASE_BITS = PASSPHRASE_WORDS * BITS_PER_WORD;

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

export function generatePassphrase(): string {
  return Array.from({ length: PASSPHRASE_WORDS }, () => WORDS[randomIndex(WORDS.length)]).join(' ');
}
