import type { App } from '../model';
import { foldEmoji, rank } from './text';
import type { LocalMessage, YearStats } from './types';

const REACTION_CAP = 5;

export function mediaStats(msgs: LocalMessage[], app: App): YearStats['media'] {
  const out: YearStats['media'] = { photo: 0, video: 0, voice: 0, voiceSeconds: app === 'telegram' ? 0 : null, sticker: 0, gif: 0, file: 0, other: 0, links: 0 };
  for (const msg of msgs) {
    if (msg.media !== undefined) out[msg.media]++;
    if (out.voiceSeconds !== null) out.voiceSeconds += msg.voiceSeconds ?? 0;
    out.links += msg.text.match(/https?:\/\/\S+/g)?.length ?? 0;
  }
  return out;
}

export function reactionStats(msgs: LocalMessage[], app: App): YearStats['reactions'] {
  if (app !== 'telegram') return null;
  const counts = new Map<string, number>();
  const bySender = new Map<string, number>();
  for (const msg of msgs) {
    for (const r of msg.reactions ?? []) {
      const e = foldEmoji(r.emoji);
      counts.set(e, (counts.get(e) ?? 0) + 1);
      bySender.set(r.from, (bySender.get(r.from) ?? 0) + 1);
    }
  }
  return { top: rank(counts, REACTION_CAP), bySender: Object.fromEntries(bySender) };
}
