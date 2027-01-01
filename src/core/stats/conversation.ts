import type { LocalMessage, YearStats } from './types';

const CONVERSATION_GAP_MS = 6 * 3600_000;
const REPLY_MAX_MS = 12 * 3600_000;

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

// Input is sorted by ts. Gaps use raw ts differences: real elapsed time is what matters.
export function conversationStats(msgs: LocalMessage[]): Pick<YearStats, 'starters' | 'replyMedianSeconds' | 'repliesReceived'> {
  const m = conversationMaps(msgs);
  return { starters: Object.fromEntries(m.starters), replyMedianSeconds: Object.fromEntries(m.replyMedianSeconds), repliesReceived: Object.fromEntries(m.repliesReceived) };
}

/** Map-based so hostile sender names (`__proto__`, `toString`) stay ordinary keys. */
export function conversationMaps(msgs: LocalMessage[]): { starters: Map<string, number>; replyMedianSeconds: Map<string, number | null>; repliesReceived: Map<string, number> } {
  const starters = new Map<string, number>();
  const repliesReceived = new Map<string, number>();
  const gaps = new Map<string, number[]>();
  for (const msg of msgs) {
    starters.set(msg.sender, 0);
    repliesReceived.set(msg.sender, 0);
    gaps.set(msg.sender, gaps.get(msg.sender) ?? []);
  }
  let prev: LocalMessage | null = null;
  for (const msg of msgs) {
    if (prev === null || msg.ts - prev.ts >= CONVERSATION_GAP_MS) starters.set(msg.sender, starters.get(msg.sender)! + 1);
    if (prev !== null && prev.sender !== msg.sender && msg.ts - prev.ts <= REPLY_MAX_MS) gaps.get(msg.sender)!.push((msg.ts - prev.ts) / 1000);
    if (msg.replyTo !== undefined && msg.replyTo !== msg.sender && repliesReceived.has(msg.replyTo)) repliesReceived.set(msg.replyTo, repliesReceived.get(msg.replyTo)! + 1);
    prev = msg;
  }
  const replyMedianSeconds = new Map<string, number | null>();
  for (const [sender, g] of gaps) replyMedianSeconds.set(sender, median(g));
  return { starters, replyMedianSeconds, repliesReceived };
}
