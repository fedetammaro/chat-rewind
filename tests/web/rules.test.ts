import { describe, expect, it } from 'vitest';
import type { Quote, YearStats } from '../../src/core/stats/types.ts';
import { SLIDE_ORDER, hasTile, heatScale, visibleSlides } from '../../src/web/slides/rules.ts';

const quote: Quote = { ts: 1, sender: 'A', text: 'ciao' };

function baseStats(): YearStats {
  return {
    version: 1, year: 2025, app: 'telegram', kind: 'group', title: 'Test',
    coverage: { first: 0, last: 1, fullYear: true },
    totals: { messages: 10, perDay: 1, bySender: { A: 10 } },
    hourHistogram: new Array<number>(24).fill(0), busiestHour: { hour: 0, count: 0 },
    weekdayHistogram: new Array<number>(7).fill(0), busiestWeekday: { weekday: 0, count: 0 },
    busiestDay: { date: '2025-01-01', count: 1, first: quote },
    heatmap: { '2025-01-01': 1 },
    longestStreak: { days: 5, start: '2025-01-01', end: '2025-01-05' },
    topEmoji: [{ key: '😀', count: 3 }], topWords: [{ key: 'ciao', count: 3 }],
    firstOfYear: quote, firstOfMonth: new Array<Quote | null>(12).fill(quote),
    nightOwl: { share: 0.1, latest: quote },
    starters: { A: 1 },
    replyMedianSeconds: { A: 30 }, repliesReceived: { A: 4 },
    media: { photo: 1, video: 0, voice: 0, voiceSeconds: null, sticker: 0, gif: 0, file: 0, other: 0, links: 0 },
    reactions: { top: [{ key: '👍', count: 2 }], bySender: { A: 2 } },
    titles: [],
    previousYear: { messages: 5, deltaPct: 100 },
  };
}

const without = (id: string, stats: YearStats) => expect(visibleSlides(stats)).toEqual(SLIDE_ORDER.filter((s) => s !== id));

describe('visibleSlides', () => {
  it('shows everything for a full group chat', () => {
    expect(visibleSlides(baseStats())).toEqual(SLIDE_ORDER);
  });
  it('hides streak under 2 days', () => {
    const s = baseStats(); s.longestStreak.days = 1; without('streak', s);
  });
  it('hides emoji and words when empty', () => {
    const s = baseStats(); s.topEmoji = []; without('emoji', s);
    const w = baseStats(); w.topWords = []; without('words', w);
  });
  it('hides reply-speed when all medians are null', () => {
    const s = baseStats(); s.replyMedianSeconds = { A: null, B: null }; without('reply-speed', s);
  });
  it('hides replies when none received', () => {
    const s = baseStats(); s.repliesReceived = { A: 0, B: 0 }; without('replies', s);
  });
  it('hides night-owl without a latest message', () => {
    const s = baseStats(); s.nightOwl.latest = null; without('night-owl', s);
  });
  it('hides months when every month is empty', () => {
    const s = baseStats(); s.firstOfMonth = new Array<Quote | null>(12).fill(null); without('months', s);
  });
  it('hides media when all counts and links are 0, keeps it for links only', () => {
    const s = baseStats(); s.media.photo = 0; without('media', s);
    const l = baseStats(); l.media.photo = 0; l.media.links = 2;
    expect(visibleSlides(l)).toEqual(SLIDE_ORDER);
  });
  it('hides reactions when null', () => {
    const s = baseStats(); s.reactions = null; without('reactions', s);
  });
  it('hides reactions when there are none', () => {
    const s = baseStats(); s.reactions = { top: [], bySender: {} }; without('reactions', s);
  });
  it('hides leaderboard for private chats', () => {
    const s = baseStats(); s.kind = 'private'; without('leaderboard', s);
  });
  it('hides year-over-year without previousYear', () => {
    const s = baseStats(); delete s.previousYear; without('year-over-year', s);
  });
  it('always starts with intro and ends with outro', () => {
    const s = baseStats();
    s.longestStreak.days = 0; s.topEmoji = []; s.topWords = []; s.reactions = null; s.kind = 'private'; delete s.previousYear;
    const out = visibleSlides(s);
    expect(out[0]).toBe('intro');
    expect(out.at(-1)).toBe('outro');
  });
});

describe('hasTile', () => {
  it('is false only for intro and outro', () => {
    expect(hasTile('intro')).toBe(false);
    expect(hasTile('outro')).toBe(false);
    expect(hasTile('totals')).toBe(true);
  });
});

describe('heatScale', () => {
  const legend = (counts: number[]) => heatScale(counts).legend.map((r) => [r.level, r.label]);

  it('normal year: quartile bounds, a count at a bound takes the lower level', () => {
    const s = heatScale([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(s.level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(legend([1, 2, 3, 4, 5, 6, 7, 8])).toEqual([[0, '0'], [1, '1–2'], [2, '3–4'], [3, '5–6'], [4, '7–8']]);
  });
  it('one exceptional day does not flatten the others', () => {
    const counts = [10, 20, 30, 40, 50, 60, 70, 400];
    const s = heatScale(counts);
    expect(counts.map(s.level)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(legend(counts).at(-1)).toEqual([4, '61–400']);
  });
  it('drops empty levels when bounds repeat, and shows a single number when lo = hi', () => {
    const s = heatScale([1, 1, 1, 1, 5]);
    expect([1, 5].map(s.level)).toEqual([1, 4]);
    expect(legend([1, 1, 1, 1, 5])).toEqual([[0, '0'], [1, '1'], [4, '2–5']]);
  });
  it('a single active day', () => {
    expect(heatScale([7]).level(7)).toBe(1);
    expect(legend([7])).toEqual([[0, '0'], [1, '1–7']]);
  });
  it('no active days', () => {
    expect(heatScale([]).level(0)).toBe(0);
    expect(legend([])).toEqual([[0, '0']]);
  });
  it('ignores zero counts', () => {
    expect(legend([0, 0, 1, 2, 3, 4])).toEqual(legend([1, 2, 3, 4]));
  });
  it('does not depend on input order', () => {
    expect(legend([8, 1, 6, 3, 2, 7, 4, 5])).toEqual(legend([1, 2, 3, 4, 5, 6, 7, 8]));
  });
  it('does not mutate its input', () => {
    const counts = [3, 1, 2];
    heatScale(counts);
    expect(counts).toEqual([3, 1, 2]);
  });
  it('a count above every bound falls back to the highest legend level', () => {
    expect(heatScale([7]).level(99)).toBe(1);
    expect(heatScale([]).level(5)).toBe(0);
  });
  it('the busiest day takes the highest legend level', () => {
    for (const counts of [[1, 2, 3, 4, 5, 6, 7, 8], [10, 20, 30, 40, 50, 60, 70, 400], [1, 1, 1, 1, 5], [7], [500, 1500]]) {
      const s = heatScale(counts);
      expect(s.level(Math.max(...counts))).toBe(s.legend.at(-1)!.level);
    }
  });
  it('formats thousands', () => {
    // n = 2: bounds are 500, 500, 1500, 1500, so level 2 is dropped and 1500 is level 3.
    expect(legend([500, 1500])).toEqual([[0, '0'], [1, '1–500'], [3, '501–1.500']]);
  });
});
