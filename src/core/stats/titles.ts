import type { ChatKind } from '../model';
import { conversationMaps } from './conversation';
import type { LocalMessage, TitleId, YearStats } from './types';

export const TITLE_ORDER: readonly TitleId[] = ['chatterbox', 'ghost', 'novelist', 'night-owl', 'starter', 'speedster', 'photographer', 'voice-actor', 'sticker-lord', 'early-bird'];

const MIN_SENDERS = 3;

/** Higher score wins; null means the sender is not eligible for the title. */
type Scores = Map<string, number | null>;

function countBy(msgs: LocalMessage[], pred: (m: LocalMessage) => boolean): Scores {
  const out: Scores = new Map();
  for (const m of msgs) out.set(m.sender, (out.get(m.sender) ?? 0) + (pred(m) ? 1 : 0));
  return out;
}

function positive(scores: Scores): Scores {
  return new Map([...scores].map(([s, v]) => [s, v === null || v <= 0 ? null : v]));
}

function averageTextLength(msgs: LocalMessage[]): Scores {
  const sums = new Map<string, { total: number; n: number }>();
  for (const m of msgs) {
    if (m.text.length === 0) continue;
    const e = sums.get(m.sender) ?? { total: 0, n: 0 };
    e.total += m.text.length;
    e.n++;
    sums.set(m.sender, e);
  }
  return new Map([...sums].map(([s, e]) => [s, e.total / e.n]));
}

export function groupTitles(msgs: LocalMessage[], kind: ChatKind): YearStats['titles'] {
  if (kind === 'private') return [];
  const total = countBy(msgs, () => true);
  if (total.size < MIN_SENDERS) return [];
  const { starters, replyMedianSeconds } = conversationMaps(msgs);

  const scores: Record<TitleId, Scores> = {
    chatterbox: total,
    ghost: new Map([...total].map(([s, v]) => [s, -v!])),
    novelist: averageTextLength(msgs),
    'night-owl': positive(countBy(msgs, (m) => m.local.hour <= 4)),
    starter: positive(starters),
    speedster: new Map([...replyMedianSeconds].map(([s, v]) => [s, v === null ? null : -v])),
    photographer: positive(countBy(msgs, (m) => m.media === 'photo')),
    'voice-actor': positive(countBy(msgs, (m) => m.media === 'voice')),
    'sticker-lord': positive(countBy(msgs, (m) => m.media === 'sticker')),
    'early-bird': positive(countBy(msgs, (m) => m.local.hour >= 5 && m.local.hour <= 8)),
  };

  const titled = new Set<string>();
  const out: YearStats['titles'] = [];
  for (const title of TITLE_ORDER) {
    let best: { sender: string; score: number } | undefined;
    for (const [sender, score] of scores[title]) {
      if (score === null || titled.has(sender)) continue;
      if (!best || score > best.score || (score === best.score && sender.localeCompare(best.sender, 'it') < 0)) best = { sender, score };
    }
    if (best) {
      titled.add(best.sender);
      out.push({ sender: best.sender, title });
    }
  }
  return out;
}
