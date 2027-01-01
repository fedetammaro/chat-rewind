import { describe, expect, it } from 'vitest';
import { mediaStats, reactionStats } from '../../../src/core/stats/media';
import { loc, m } from './helpers';

describe('media stats', () => {
  it('counts media kinds and links', () => {
    const ms = loc([m('2026-01-01 10:00', 'A', '', { media: 'photo' }), m('2026-01-01 10:01', 'A', '', { media: 'voice', voiceSeconds: 12 }),
      m('2026-01-01 10:02', 'A', '', { media: 'voice', voiceSeconds: 18 }), m('2026-01-01 10:03', 'A', 'vedi https://a.it e http://b.it')]);
    expect(mediaStats(ms, 'telegram')).toEqual({ photo: 1, video: 0, voice: 2, voiceSeconds: 30, sticker: 0, gif: 0, file: 0, other: 0, links: 2 });
    expect(mediaStats(ms, 'whatsapp').voiceSeconds).toBeNull();
  });
  it('reactions: null for WhatsApp, top emoji and givers for Telegram', () => {
    const ms = loc([m('2026-01-01 10:00', 'A', 'x', { reactions: [{ emoji: '❤', from: 'B' }, { emoji: '😂', from: 'A' }] }),
      m('2026-01-01 10:01', 'B', 'x', { reactions: [{ emoji: '❤️', from: 'A' }] })]);
    expect(reactionStats(ms, 'whatsapp')).toBeNull();
    expect(reactionStats(ms, 'telegram')).toEqual({ top: [{ key: '❤', count: 2 }, { key: '😂', count: 1 }], bySender: { A: 2, B: 1 } });
  });
});
