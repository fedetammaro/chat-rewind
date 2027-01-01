import type { ChatExport, ChatKind } from '../model';
import { conversationStats } from './conversation';
import { mediaStats, reactionStats } from './media';
import { firstMessages, nightOwl, topEmoji, topWords } from './text';
import { groupTitles } from './titles';
import { sliceYear } from './types';
import type { YearStats } from './types';
import { guessFullYear as guess, volumeStats } from './volume';

/** Pre-fills the admin's "does this export cover the whole year?" question. Throws RangeError when the year has no messages. */
export function guessFullYear(chat: ChatExport, year: number): boolean {
  return guess(sliceYear(chat, year), chat.messages, year);
}

/** `opts.fullYear`, when given, is the admin-confirmed coverage and overrides the guess. */
export function computeYearStats(chat: ChatExport, year: number, kind: ChatKind, opts: { fullYear?: boolean } = {}): YearStats {
  const msgs = sliceYear(chat, year); // throws RangeError when the year has no messages
  return {
    version: 1,
    year,
    app: chat.app,
    kind,
    title: chat.title,
    ...volumeStats(msgs, chat.messages, year, opts.fullYear),
    topEmoji: topEmoji(msgs),
    topWords: topWords(msgs),
    ...firstMessages(msgs),
    nightOwl: nightOwl(msgs),
    ...conversationStats(msgs),
    media: mediaStats(msgs, chat.app),
    reactions: reactionStats(msgs, chat.app),
    titles: groupTitles(msgs, kind),
  };
}

export function compareYears(current: YearStats, previous: YearStats): NonNullable<YearStats['previousYear']> {
  const cur = current.totals.messages;
  const prev = previous.totals.messages;
  return { messages: prev, deltaPct: prev === 0 ? null : Math.round(((cur - prev) / prev) * 100) };
}
