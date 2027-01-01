import { describe, expect, it } from 'vitest';
import { normalizePassword } from '../../../src/core/crypto/envelope';
import {
  PASSPHRASE_BITS,
  PASSPHRASE_WORDS,
  generatePassphrase,
  randomIndex,
} from '../../../src/core/crypto/passphrase';
import { WORDS } from '../../../src/core/crypto/wordlist';

const OFFENSIVE_WORDS = [
  'cazzo', 'cazzi', 'cazzata', 'cazzate', 'coglione', 'coglioni', 'culo', 'culi', 'figa', 'fica',
  'fighe', 'merda', 'merde', 'stronzo', 'stronza', 'stronzi', 'stronze', 'puttana', 'puttane',
  'troia', 'troie', 'zoccola', 'zoccole', 'mignotta', 'bastardo', 'bastarda', 'bastardi', 'vaffa',
  'minchia', 'frocio', 'froci', 'ricchione', 'negro', 'negri', 'negra', 'negre', 'terrone',
  'terroni', 'mongolo', 'mongola', 'ritardato', 'ritardata', 'porco', 'porca', 'sborra', 'pompino',
  'pompini', 'scopare', 'scopata', 'fottere', 'fottuto', 'fottuta', 'inculare', 'puttanata', 'pene',
  'vagina', 'sesso', 'porno', 'orgasmo', 'stupro', 'stuprare', 'pedofilo', 'nazista', 'fascista',
  'hitler', 'duce',
  'stupri', 'perdio', 'segata', 'tette', 'tetta', 'sgozzo', 'ammazzo',
  'cretina', 'cretine', 'idiota', 'idiote', 'scemo', 'scemi', 'fesso', 'fessa', 'babbeo', 'ebete', 'ebeti',
  'storpio', 'strage', 'stragi', 'droga', 'oppio', 'vomito', 'boiata', 'fetente',
];

describe('passphrase', () => {
  it('wordlist contains no offensive words', () => {
    expect(WORDS.filter((w) => OFFENSIVE_WORDS.includes(w))).toEqual([]);
  });

  it('wordlist is unique, lowercase ASCII, 4-9 letters, and large enough', () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.every((w) => /^[a-z]{4,9}$/.test(w))).toBe(true);
    expect(WORDS.length).toBeGreaterThanOrEqual(4096);
    expect(WORDS).toContain('amico'); // sanity: it is Italian ('casa' is not in the source list)
  });
  it('uses enough words for at least 50 bits', () => {
    expect(PASSPHRASE_WORDS).toBeGreaterThanOrEqual(4);
    expect(PASSPHRASE_BITS).toBeGreaterThanOrEqual(50);
    expect((PASSPHRASE_WORDS - 1) * Math.log2(WORDS.length) < 50 || PASSPHRASE_WORDS === 4).toBe(true); // smallest such k
  });
  it('generates space-separated list words that survive normalization', () => {
    const p = generatePassphrase();
    const parts = p.split(' ');
    expect(parts).toHaveLength(PASSPHRASE_WORDS);
    expect(parts.every((w) => WORDS.includes(w))).toBe(true);
    expect(normalizePassword(p)).toBe(p);
    expect(generatePassphrase()).not.toBe(p);
  });
  it('rejects biased random values', () => {
    const seq = [0xffffffff, 5];
    const fake = (buf: Uint32Array) => {
      buf[0] = seq.shift()!;
      return buf;
    };
    expect(randomIndex(7776, fake)).toBe(5);
  });
  it('rejects a non-positive range', () => expect(() => randomIndex(0)).toThrow(RangeError));
});
