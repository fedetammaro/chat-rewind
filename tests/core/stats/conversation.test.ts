import { describe, expect, it } from 'vitest';
import { conversationStats } from '../../../src/core/stats/conversation';
import { loc, m } from './helpers';

describe('conversation stats', () => {
  it('first message and messages after >= 6h of silence start conversations', () => {
    const s = conversationStats(loc([m('2026-01-01 08:00', 'A'), m('2026-01-01 13:59', 'B'), m('2026-01-01 19:59', 'B'), m('2026-01-02 01:58', 'A')]));
    expect(s.starters).toEqual({ A: 1, B: 1 }); // gaps: 5h59 (no), exactly 6h (yes), 5h59 (no)
  });
  it('reply median per sender ignores same-sender runs and gaps over 12h', () => {
    const s = conversationStats(loc([
      m('2026-01-01 10:00', 'A'), m('2026-01-01 10:10', 'B'), m('2026-01-01 10:11', 'B'),
      m('2026-01-01 10:31', 'A'), m('2026-01-01 10:41', 'B'), m('2026-01-02 12:00', 'A'),
    ]));
    expect(s.replyMedianSeconds).toEqual({ A: 1200, B: 600 }); // A's 25h gap is ignored
  });
  it('median of an even count averages the middle pair; null without replies', () => {
    const s = conversationStats(loc([m('2026-01-01 10:00', 'A'), m('2026-01-01 10:01', 'B'), m('2026-01-01 10:02', 'A'), m('2026-01-01 10:05', 'B'), m('2026-01-01 10:06', 'C')]));
    expect(s.replyMedianSeconds.B).toBe(120); // gaps 60s and 180s
    expect(conversationStats(loc([m('2026-01-01 10:00', 'A')])).replyMedianSeconds).toEqual({ A: null });
  });
  it('replies received exclude self-replies', () => {
    const s = conversationStats(loc([m('2026-01-01 10:00', 'A', 'x', { replyTo: 'B' }), m('2026-01-01 10:01', 'B', 'x', { replyTo: 'B' })]));
    expect(s.repliesReceived).toEqual({ A: 0, B: 1 });
  });
  it('a reply between 6h and 12h counts as a reply and a conversation start', () => {
    const s = conversationStats(loc([m('2026-01-01 10:00', 'A'), m('2026-01-01 20:00', 'B')]));
    expect(s.replyMedianSeconds.B).toBe(36000);
    expect(s.starters).toEqual({ A: 1, B: 1 });
  });
  it('a reply gap of exactly 12h still counts; beyond it does not', () => {
    const s = conversationStats(loc([m('2026-01-01 10:00', 'A'), m('2026-01-01 22:00', 'B'), m('2026-01-02 10:01', 'A')]));
    expect(s.replyMedianSeconds).toEqual({ A: null, B: 43200 });
  });
  it('ignores replyTo names that are not senders, even inherited property names', () => {
    const s = conversationStats(loc([m('2026-01-01 10:00', 'A', 'x', { replyTo: 'toString' })]));
    expect(s.repliesReceived).toEqual({ A: 0 });
  });
});
