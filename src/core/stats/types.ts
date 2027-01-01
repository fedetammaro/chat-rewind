import type { App, ChatExport, ChatKind, MediaKind, Message } from '../model';
import { romeParts } from '../time';
import type { LocalParts } from '../time';

export type LocalMessage = Message & { local: LocalParts };
export interface Quote { ts: number; sender: string; text: string; media?: MediaKind }
export interface Ranked { key: string; count: number }
export type TitleId = 'chatterbox' | 'ghost' | 'novelist' | 'night-owl' | 'starter' | 'speedster' | 'photographer' | 'voice-actor' | 'sticker-lord' | 'early-bird';
export interface YearStats {
  version: 1; year: number; app: App; kind: ChatKind; title: string;
  coverage: { first: number; last: number; fullYear: boolean };
  totals: { messages: number; perDay: number; bySender: Record<string, number> };
  hourHistogram: number[]; busiestHour: { hour: number; count: number };
  weekdayHistogram: number[]; busiestWeekday: { weekday: number; count: number };
  busiestDay: { date: string; count: number; first: Quote };
  heatmap: Record<string, number>;                       // only days with messages
  longestStreak: { days: number; start: string; end: string };
  topEmoji: Ranked[]; topWords: Ranked[];
  firstOfYear: Quote; firstOfMonth: (Quote | null)[];   // 12 entries
  nightOwl: { share: number; latest: Quote | null };
  starters: Record<string, number>;
  replyMedianSeconds: Record<string, number | null>;
  repliesReceived: Record<string, number>;
  media: { photo: number; video: number; voice: number; voiceSeconds: number | null; sticker: number; gif: number; file: number; other: number; links: number };
  reactions: { top: Ranked[]; bySender: Record<string, number> } | null;
  titles: { sender: string; title: TitleId }[];
  previousYear?: { messages: number; deltaPct: number | null };
  message?: string;                                      // set by the admin, not computed
}

export function toQuote(m: Message): Quote {
  const q: Quote = { ts: m.ts, sender: m.sender, text: m.text };
  if (m.media !== undefined) q.media = m.media;
  return q;
}

export function sliceYear(chat: ChatExport, year: number): LocalMessage[] {
  const out: LocalMessage[] = [];
  for (const m of chat.messages) {
    const local = romeParts(m.ts);
    if (local.year === year) out.push({ ...m, local });
  }
  // Array.prototype.sort is stable, so equal timestamps keep export order.
  out.sort((a, b) => a.ts - b.ts);
  if (out.length === 0) throw new RangeError(`no messages in ${year}`);
  return out;
}
