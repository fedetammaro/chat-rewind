import { fmtInt } from '../lib/format.ts';
import type { YearStats } from '../../core/stats/types.ts';

export type SlideId = 'intro' | 'totals' | 'first-of-year' | 'hours' | 'weekdays' | 'heatmap' | 'streak' | 'busiest-day' | 'emoji' | 'words' | 'starters' | 'reply-speed' | 'replies' | 'night-owl' | 'months' | 'media' | 'reactions' | 'leaderboard' | 'year-over-year' | 'outro';

export const SLIDE_ORDER: readonly SlideId[] = ['intro', 'totals', 'first-of-year', 'hours', 'weekdays', 'heatmap', 'streak', 'busiest-day', 'emoji', 'words', 'starters', 'reply-speed', 'replies', 'night-owl', 'months', 'media', 'reactions', 'leaderboard', 'year-over-year', 'outro'];

// Slides without a condition are always shown.
const HIDDEN_WHEN: Partial<Record<SlideId, (s: YearStats) => boolean>> = {
  streak: (s) => s.longestStreak.days < 2,
  emoji: (s) => s.topEmoji.length === 0,
  words: (s) => s.topWords.length === 0,
  'reply-speed': (s) => Object.values(s.replyMedianSeconds).every((v) => v === null),
  replies: (s) => Object.values(s.repliesReceived).reduce((a, b) => a + b, 0) === 0,
  'night-owl': (s) => s.nightOwl.latest === null,
  months: (s) => s.firstOfMonth.every((q) => q === null),
  media: (s) => s.media.photo + s.media.video + s.media.voice + s.media.sticker + s.media.gif + s.media.file + s.media.other + s.media.links === 0,
  reactions: (s) => s.reactions === null || s.reactions.top.length === 0,
  leaderboard: (s) => s.kind === 'private',
  'year-over-year': (s) => s.previousYear === undefined,
};

export function visibleSlides(stats: YearStats): SlideId[] {
  return SLIDE_ORDER.filter((id) => !HIDDEN_WHEN[id]?.(stats));
}

export function hasTile(id: SlideId): boolean {
  return id !== 'intro' && id !== 'outro';
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export interface HeatScale {
  level: (count: number) => HeatLevel;
  legend: { level: HeatLevel; label: string }[]; // always starts with { level: 0, label: '0' }
}

export function heatScale(counts: readonly number[]): HeatScale {
  const active = counts.filter((c) => c > 0).sort((a, b) => a - b);
  const n = active.length;
  const bounds = [1, 2, 3, 4].map((k) => active[Math.ceil((k / 4) * n) - 1] ?? 0);
  const legend: HeatScale['legend'] = [{ level: 0, label: '0' }];
  let prev = 0;
  bounds.forEach((hi, i) => {
    if (hi <= prev) return;
    const lo = prev + 1;
    legend.push({ level: (i + 1) as HeatLevel, label: lo === hi ? fmtInt(hi) : `${fmtInt(lo)}–${fmtInt(hi)}` });
    prev = hi;
  });
  const top = legend[legend.length - 1]!.level;
  return {
    level: (count) => (count <= 0 ? 0 : ((bounds.findIndex((b) => b >= count) + 1 || top) as HeatLevel)),
    legend,
  };
}
