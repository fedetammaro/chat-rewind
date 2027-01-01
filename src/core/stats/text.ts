import { STOPWORDS } from './stopwords';
import { toQuote } from './types';
import type { LocalMessage, Quote, Ranked } from './types';

const WORD_CAP = 10;
const EMOJI_CAP = 5;
const NIGHT_LAST_HOUR = 4;
// Laughs of any length (ahah, eheh, ahhh, ahi...): only vowels and h, with at least one h.
const LAUGH_RE = /^[aeiouh]*h[aeiouh]*$/;
// Chat filler made of a repeated syllable: ok, okk, okok / sisi, sisisi / nono, nonono.
const REPEAT_RE = /^(?:ok+)+$|^(?:si){2,}$|^(?:no){2,}$/;

const wordSeg = new Intl.Segmenter('it', { granularity: 'word' });
const graphemeSeg = new Intl.Segmenter('it', { granularity: 'grapheme' });

// Emoji grapheme: emoji-presentation char, VS16, flag pair, or a pictograph in Misc Symbols/Dingbats
// (U+2600-27BF, rendered as emoji by chat apps even without VS16). Bare ©, ™, ‼ etc. are text.
const EMOJI_RE = /\p{Emoji_Presentation}|\u{FE0F}|^\p{Regional_Indicator}{2}$|^(?=\p{Extended_Pictographic})[\u{2600}-\u{27BF}]/u;

export function foldEmoji(e: string): string {
  return e.replace(/\u{FE0F}|[\u{1F3FB}-\u{1F3FF}]/gu, '');
}

export function rank(counts: Map<string, number>, cap: number): Ranked[] {
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'it'))
    .slice(0, cap);
}

export function topWords(msgs: LocalMessage[]): Ranked[] {
  const counts = new Map<string, number>();
  for (const msg of msgs) {
    const text = msg.text.replace(/https?:\/\/\S+/g, ' ').replace(/\bwww\.\S+/gi, ' ').replace(/@\w+/g, ' ');
    for (const { segment, isWordLike } of wordSeg.segment(text)) {
      if (!isWordLike) continue;
      const w = segment.replace(/^.*['’]/u, '').toLowerCase();
      if (!/^\p{L}{3,}$/u.test(w) || STOPWORDS.has(w) || LAUGH_RE.test(w) || REPEAT_RE.test(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
  return rank(counts, WORD_CAP);
}

export function topEmoji(msgs: LocalMessage[]): Ranked[] {
  const counts = new Map<string, number>();
  for (const msg of msgs) {
    for (const { segment } of graphemeSeg.segment(msg.text)) {
      if (!EMOJI_RE.test(segment)) continue;
      const e = foldEmoji(segment);
      counts.set(e, (counts.get(e) ?? 0) + 1);
    }
  }
  return rank(counts, EMOJI_CAP);
}

// Input is sorted by ts (sliceYear guarantees it), so the first hit per month is the earliest.
export function firstMessages(msgs: LocalMessage[]): { firstOfYear: Quote; firstOfMonth: (Quote | null)[] } {
  const first = msgs[0];
  if (first === undefined) throw new RangeError('no messages');
  const firstOfMonth: (Quote | null)[] = Array.from({ length: 12 }, () => null);
  for (const msg of msgs) firstOfMonth[msg.local.month - 1] ??= toQuote(msg);
  return { firstOfYear: toQuote(first), firstOfMonth };
}

// Input is sorted by ts, so a strict comparison keeps the earlier date on equal times.
export function nightOwl(msgs: LocalMessage[]): { share: number; latest: Quote | null } {
  let night = 0;
  let best: LocalMessage | null = null;
  const minutes = (x: LocalMessage) => x.local.hour * 60 + x.local.minute;
  for (const msg of msgs) {
    if (msg.local.hour > NIGHT_LAST_HOUR) continue;
    night++;
    if (best === null || minutes(msg) > minutes(best)) best = msg;
  }
  return { share: msgs.length === 0 ? 0 : night / msgs.length, latest: best === null ? null : toQuote(best) };
}
