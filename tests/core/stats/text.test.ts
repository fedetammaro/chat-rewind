import { describe, expect, it } from 'vitest';
import { firstMessages, foldEmoji, nightOwl, topEmoji, topWords } from '../../../src/core/stats/text';
import { STOPWORDS } from '../../../src/core/stats/stopwords';
import type { Ranked } from '../../../src/core/stats/types';
import { loc, m } from './helpers';

const byCountThenKey = (a: Ranked, b: Ranked) => b.count - a.count || a.key.localeCompare(b.key, 'it');

describe('text stats', () => {
  it('has the stopword list expected by the tests', () => {
    for (const w of ['che', 'the', 'non', 'and', 'you']) expect(STOPWORDS.has(w)).toBe(true);
    expect(STOPWORDS.has('ciao')).toBe(false);
    expect(STOPWORDS.has('esito')).toBe(false);
  });
  it('folds variation selectors and skin tones', () => {
    expect(foldEmoji('🙏🏻')).toBe('🙏');
    expect(foldEmoji('❤️')).toBe('❤');
  });
  it('counts words case-insensitively, dropping stopwords, links, mentions, numbers and short words', () => {
    const w = topWords(loc([m('2026-01-01 10:00', 'A', "Ciao ciao CIAO che the ok 2026 @marco https://x.it/a l'esito")]));
    expect(w).toEqual([{ key: 'ciao', count: 3 }, { key: 'esito', count: 1 }]);
  });
  it('caps words at 10 and breaks ties alphabetically', () => {
    const words = 'zeta alfa beta gamma delta epsilon kappa lambda sigma omega tau'.split(' ');
    expect(topWords(loc([m('2026-01-01 10:00', 'A', words.join(' '))])).map((r) => r.key)).toEqual(
      [...words].sort((a, b) => a.localeCompare(b, 'it')).slice(0, 10));
  });
  it('drops www links, case-insensitively, before counting words', () => {
    const w = topWords(loc([m('2026-01-01 10:00', 'A', 'vedi www.Esempio.it/pagina ciao')]));
    expect(w.map((r) => r.key).sort()).toEqual(['ciao', 'vedi']);
  });
  it('excludes chat filler words', () => {
    const fillers = ('tipo cioè cioe comunque praticamente insomma magari niente nulla vabbè vabbe vabbuò ok okay oki sisi nono mah beh bho ' +
      'lol kek asd xd xdd lmao').split(' ');
    expect(topWords(loc([m('2026-01-01 10:00', 'A', fillers.join(' '))]))).toEqual([]);
  });
  it('excludes English chat filler, whatever the interface language is', () => {
    const fillers = 'yeah yep nope gonna wanna gotta like really okay hey well thanks please yes she\'s don\'t';
    expect(topWords(loc([m('2026-01-01 10:00', 'A', fillers)]))).toEqual([]);
  });
  it('excludes laughs of any length and case', () => {
    const laughs = 'ahah ahahahahha haha eheh ihih ahhh ahi ehi aho AHAHAH Ahahah';
    expect(topWords(loc([m('2026-01-01 10:00', 'A', laughs)]))).toEqual([]);
  });
  it('excludes cmq and repeated ok/si/no chatter but keeps real words', () => {
    expect(topWords(loc([m('2026-01-01 10:00', 'A', 'cmq okk okok okkk sisisi sisi nonono nono')]))).toEqual([]);
    const w = topWords(loc([m('2026-01-01 10:00', 'A', 'nonna sino okapi sisma')]));
    expect(w.map((r) => r.key).sort()).toEqual(['nonna', 'okapi', 'sino', 'sisma']);
  });
  it('still counts words that merely contain h or filler prefixes', () => {
    const w = topWords(loc([m('2026-01-01 10:00', 'A', 'tipografia casa hotel')]));
    expect(w.map((r) => r.key).sort()).toEqual(['casa', 'hotel', 'tipografia']);
  });
  it('counts emoji with skin tones and variation selectors folded', () => {
    const e = topEmoji(loc([m('2026-01-01 10:00', 'A', '😂😂🙏🏻 🙏 ❤️'), m('2026-01-01 10:01', 'B', '❤')]));
    expect(e).toEqual([{ key: '❤', count: 2 }, { key: '🙏', count: 2 }, { key: '😂', count: 2 }].sort(byCountThenKey));
  });
  it('counts a flag (regional-indicator pair) as one emoji', () => {
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '🇮🇹 🇮🇹 🇫🇷')]))).toEqual(
      [{ key: '🇮🇹', count: 2 }, { key: '🇫🇷', count: 1 }]);
  });
  it('ignores text-default pictographs unless VS16 follows or they are in U+2600-27BF', () => {
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '© ® ™ ‼ ⁉ ℹ ↔')]))).toEqual([]);
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '❤️ ‼️')]))).toEqual(
      [{ key: '‼', count: 1 }, { key: '❤', count: 1 }].sort(byCountThenKey));
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '☀')]))).toEqual([{ key: '☀', count: 1 }]);
  });
  it('keeps ZWJ sequences as one emoji', () => {
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '👨‍👩‍👧')]))).toEqual([{ key: '👨‍👩‍👧', count: 1 }]);
  });
  it('caps emoji at 5', () => {
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '😀😁😂😃😄😅')]))).toHaveLength(5);
  });
  it('does not count sticker emoji', () => {
    expect(topEmoji(loc([m('2026-01-01 10:00', 'A', '', { media: 'sticker', stickerEmoji: '😂' })]))).toEqual([]);
  });
  it('first of year and of each month, null for empty months', () => {
    const r = firstMessages(loc([m('2026-01-01 00:03', 'A', 'buon anno'), m('2026-01-05 10:00', 'B'), m('2026-03-02 10:00', 'B', '', { media: 'photo' })]));
    expect(r.firstOfYear).toMatchObject({ sender: 'A', text: 'buon anno' });
    expect(r.firstOfMonth).toHaveLength(12);
    expect(r.firstOfMonth[1]).toBeNull();
    expect(r.firstOfMonth[2]).toMatchObject({ sender: 'B', text: '', media: 'photo' });
  });
  it('night owl share uses hours 0-4 and picks the latest time of night', () => {
    const r = nightOwl(loc([m('2026-01-01 00:10', 'A'), m('2026-02-01 04:59', 'B', 'tardi'), m('2026-03-01 04:59', 'A'), m('2026-01-01 05:00', 'A')].sort((a, b) => a.ts - b.ts)));
    expect(r.share).toBeCloseTo(3 / 4, 10);
    expect(r.latest).toMatchObject({ sender: 'B', text: 'tardi' });
  });
  it('night owl with no night messages', () => {
    expect(nightOwl(loc([m('2026-01-01 12:00', 'A')]))).toEqual({ share: 0, latest: null });
  });
});
