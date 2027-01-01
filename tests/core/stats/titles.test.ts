import { describe, expect, it } from 'vitest';
import type { Message } from '../../../src/core/model';
import { groupTitles } from '../../../src/core/stats/titles';
import { loc, m } from './helpers';

const group = [
  ...Array.from({ length: 10 }, (_, i) => m(`2026-01-01 10:${String(i).padStart(2, '0')}`, 'Anna', 'ok')),
  m('2026-01-02 10:00', 'Bruno', 'si'), m('2026-01-02 10:01', 'Bruno', 'no'),
  ...Array.from({ length: 5 }, (_, i) => m(`2026-01-03 10:0${i}`, 'Carla', 'x'.repeat(300))),
];

describe('group titles', () => {
  it('assigns chatterbox, ghost and novelist to different members', () => {
    expect(groupTitles(loc(group), 'group').slice(0, 3)).toEqual([
      { sender: 'Anna', title: 'chatterbox' }, { sender: 'Bruno', title: 'ghost' }, { sender: 'Carla', title: 'novelist' }]);
  });
  it('gives each member at most one title and skips zero metrics', () => {
    const t = groupTitles(loc(group), 'group');
    expect(new Set(t.map((x) => x.sender)).size).toBe(t.length);
    expect(t.some((x) => x.title === 'photographer')).toBe(false);
  });
  it('no titles for private chats or groups under 3 senders', () => {
    expect(groupTitles(loc(group), 'private')).toEqual([]);
    expect(groupTitles(loc(group.slice(0, 12)), 'group')).toEqual([]);
  });

  // Zc, Zg and Zn soak up chatterbox, ghost and novelist so the other titles can be pinned in isolation.
  const absorbers = (): Message[] => [
    ...Array.from({ length: 30 }, (_, i) => m(`2026-02-01 12:${String(i).padStart(2, '0')}`, 'Zc')),
    m('2026-02-01 12:40', 'Zg'),
    ...Array.from({ length: 3 }, (_, i) => m(`2026-02-01 12:4${i + 1}`, 'Zn', 'y'.repeat(500))),
  ];
  const titleFor = (extra: Message[], title: string) => groupTitles(loc([...absorbers(), ...extra]), 'group').find((t) => t.title === title)?.sender;
  const times = (n: number, local: string, sender: string, text = 'x', extra: Partial<Message> = {}) => Array.from({ length: n }, () => m(local, sender, text, extra));

  it('night-owl counts Rome-local hours 0-4 only', () => {
    const utcNight = [22, 23, 24].map((min) => ({ ts: Date.UTC(2026, 6, 1, 22, min - 22 + 30), sender: 'Bea', text: 'x' })); // 00:30 Rome (CEST)
    const extra = [...times(3, '2026-03-01 05:00', 'Ann'), ...times(3, '2026-03-02 23:59', 'Cy'), ...utcNight];
    expect(titleFor(extra, 'night-owl')).toBe('Bea');
    expect(titleFor([...times(2, '2026-03-01 05:00', 'Ann'), ...times(2, '2026-03-02 23:59', 'Cy'), ...times(2, '2026-03-03 12:00', 'Bea')], 'night-owl')).toBeUndefined();
  });

  it('early-bird counts hours 5-8: 04:59 and 09:00 are outside', () => {
    const extra = [...times(3, '2026-03-02 01:00', 'Dario'), ...times(2, '2026-03-02 04:59', 'Anna'), ...times(2, '2026-03-02 04:59', 'Dee'),
      m('2026-03-02 05:00', 'Zora'), m('2026-03-02 08:59', 'Zora'), ...times(3, '2026-03-02 09:00', 'Bea')];
    expect(titleFor(extra, 'night-owl')).toBe('Dario');
    expect(titleFor(extra, 'early-bird')).toBe('Zora');
  });

  it('starter goes to the member who opens most conversations', () => {
    const extra = [...[1, 2, 3].map((d) => m(`2026-03-0${d} 15:00`, 'Ann')), ...[4, 5].map((d) => m(`2026-03-0${d} 15:00`, 'Bob')), ...[6, 7].map((d) => m(`2026-03-0${d} 15:00`, 'Cy'))];
    expect(titleFor(extra, 'starter')).toBe('Ann');
  });

  it('speedster is the lowest reply median and never a member without replies', () => {
    const day = (d: number, replier: string, min: string) => [m(`2026-03-0${d} 15:00`, 'Ann'), m(`2026-03-0${d} 15:${min}`, replier)];
    const extra = [...day(1, 'Bob', '01'), ...day(2, 'Bob', '01'), ...day(3, 'Cy', '10'), ...day(4, 'Cy', '10')];
    expect(titleFor(extra, 'speedster')).toBe('Bob');
    const noReplies = [1, 2, 3].map((d) => m(`2026-03-0${d} 15:00`, 'Ann')).concat([4, 5].map((d) => m(`2026-03-0${d} 15:00`, 'Bob')), [6, 7].map((d) => m(`2026-03-0${d} 15:00`, 'Cy')));
    expect(titleFor(noReplies, 'speedster')).toBeUndefined();
  });

  // Dee answers within the same minute, so she takes speedster and the media winners stay untitled.
  const mediaScene = (): Message[] => [
    ...times(3, '2026-02-01 13:00', 'Ann', '', { media: 'photo' }), m('2026-02-01 13:00', 'Dee'),
    ...times(2, '2026-02-01 13:01', 'Bob', '', { media: 'voice', voiceSeconds: 5 }), m('2026-02-01 13:01', 'Dee'),
    ...times(2, '2026-02-01 13:02', 'Cy', '', { media: 'sticker' }),
  ];

  it('photographer, voice-actor and sticker-lord go to the top of each media kind', () => {
    expect(titleFor(mediaScene(), 'speedster')).toBe('Dee');
    expect(titleFor(mediaScene(), 'photographer')).toBe('Ann');
    expect(titleFor(mediaScene(), 'voice-actor')).toBe('Bob');
    expect(titleFor(mediaScene(), 'sticker-lord')).toBe('Cy');
  });

  it('skips titles whose metric is zero', () => {
    for (const t of ['night-owl', 'early-bird', 'starter']) expect(titleFor(mediaScene(), t)).toBeUndefined();
    expect(titleFor(mediaScene().filter((x) => x.media !== 'sticker'), 'sticker-lord')).toBeUndefined();
  });

  it('ties go to the lower name by localeCompare("it"), not to arrival order', () => {
    // Dee replies in the same minute (speedster); the tied pair posts after her, first the later name.
    const tie = (first: string, second: string) => [...times(2, '2026-02-01 13:00', first, '', { media: 'photo' }), ...times(2, '2026-02-01 13:00', 'Dee'),
      ...times(2, '2026-02-01 13:01', second, '', { media: 'photo' })];
    expect(titleFor(tie('Bob', 'Ann'), 'photographer')).toBe('Ann');
    expect(titleFor(tie('Zoe', 'Èva'), 'photographer')).toBe('Èva'); // plain code-unit order would put È last
  });

  it('when the best member already has a title the next best gets it', () => {
    const extra = [...times(5, '2026-02-01 12:50', 'Zc', '', { media: 'photo' }), ...mediaScene()];
    expect(titleFor(extra, 'chatterbox')).toBe('Zc');
    expect(titleFor(extra, 'photographer')).toBe('Ann');
  });
});
