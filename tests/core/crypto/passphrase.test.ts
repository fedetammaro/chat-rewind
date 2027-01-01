import { describe, expect, it } from 'vitest';
import { normalizePassword } from '../../../src/core/crypto/envelope';
import { generatePassphrase, passphraseWords, randomIndex } from '../../../src/core/crypto/passphrase';
import { WORDS } from '../../../src/core/crypto/wordlist';
import { WORDS_EN } from '../../../src/core/crypto/wordlist-en';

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
  'arousal', 'bastard', 'bitch', 'cunt', 'dick', 'fuck', 'groin', 'grope', 'hate', 'lusty', 'nazi', 'nigger', 'opium',
  'penis', 'piss', 'porn', 'racism', 'rape', 'savage', 'sexual', 'shit', 'slut', 'strangle', 'suicide', 'thong', 'whore',
];
const LISTS = { it: WORDS, en: WORDS_EN };

describe.each(['it', 'en'] as const)('passphrase in %s', (lang) => {
  const words = LISTS[lang];
  const count = passphraseWords(lang);

  it('wordlist contains no offensive words', () => {
    expect(words.filter((w) => OFFENSIVE_WORDS.includes(w))).toEqual([]);
  });
  it('wordlist is unique, lowercase ASCII, 4-9 letters, and large enough', () => {
    expect(new Set(words).size).toBe(words.length);
    expect(words.every((w) => /^[a-z]{4,9}$/.test(w))).toBe(true);
    expect(words.length).toBeGreaterThanOrEqual(4096);
    expect(words).toContain({ it: 'amico', en: 'abacus' }[lang]); // sanity: it is in the right language
  });
  it('uses enough words for at least 50 bits', () => {
    const bits = Math.log2(words.length);
    expect(count).toBeGreaterThanOrEqual(4);
    expect(count * bits).toBeGreaterThanOrEqual(50);
    expect((count - 1) * bits < 50 || count === 4).toBe(true); // smallest such count
  });
  it('generates space-separated list words that survive normalization', () => {
    const p = generatePassphrase(lang);
    const parts = p.split(' ');
    expect(parts).toHaveLength(count);
    expect(parts.every((w) => words.includes(w))).toBe(true);
    expect(normalizePassword(p)).toBe(p);
    expect(generatePassphrase(lang)).not.toBe(p);
  });
});

describe('randomIndex', () => {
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
