import { describe, expect, it } from 'vitest';
import { ParseError } from '../../../src/core/model';
import { parseTelegram } from '../../../src/core/parse/telegram';

const U = 1767222180; // 2026-01-01 00:03 Rome

const tg = (messages: object[], name = 'Anna'): string =>
  JSON.stringify({ name, type: 'personal_chat', id: 1, messages });

const t = (id: number, unix: number, from: string, extra: object = {}): object => ({
  id,
  type: 'message',
  date_unixtime: String(unix),
  from,
  from_id: 'u' + id,
  text: '',
  text_entities: [],
  ...extra,
});

describe('parseTelegram', () => {
  it('parses a text message', () => {
    const c = parseTelegram(tg([t(1, U, 'Anna', { text: 'Ciao', text_entities: [{ type: 'plain', text: 'Ciao' }] })]));
    expect(c).toEqual({ app: 'telegram', title: 'Anna', participants: ['Anna'],
      messages: [{ ts: U * 1000, sender: 'Anna', text: 'Ciao' }] });
  });
  it('joins text_entities when text is an array', () => {
    const ents = [{ type: 'plain', text: 'vedi ' }, { type: 'link', text: 'https://x.it' }];
    expect(parseTelegram(tg([t(1, U, 'A', { text: ents, text_entities: ents })])).messages[0]!.text).toBe('vedi https://x.it');
  });
  it('maps media kinds', () => {
    const c = parseTelegram(tg([
      t(1, U, 'A', { photo: '(File not included)', text: 'pronti', text_entities: [{ type: 'plain', text: 'pronti' }] }),
      t(2, U + 1, 'A', { media_type: 'voice_message', duration_seconds: 12 }),
      t(3, U + 2, 'A', { media_type: 'sticker', sticker_emoji: '😂' }),
      t(4, U + 3, 'A', { media_type: 'animation' }),
      t(5, U + 4, 'A', { media_type: 'video_file' }),
      t(6, U + 5, 'A', { file: '(File not included)', mime_type: 'application/pdf' }),
      t(7, U + 6, 'A', { media_type: 'video_message' }),
      t(8, U + 7, 'A', { media_type: 'audio_file' }),
    ]));
    expect(c.messages.map((m) => m.media)).toEqual(['photo', 'voice', 'sticker', 'gif', 'video', 'file', 'video', 'file']);
    expect(c.messages[0]!.text).toBe('pronti');
    expect(c.messages[1]!.voiceSeconds).toBe(12);
    expect(c.messages[2]!.stickerEmoji).toBe('😂');
  });
  it('resolves replies to the replied-to sender', () => {
    const c = parseTelegram(tg([t(1, U, 'A'), t(2, U + 1, 'B', { reply_to_message_id: 1 }), t(3, U + 2, 'B', { reply_to_message_id: 999 })]));
    expect(c.messages[1]!.replyTo).toBe('A');
    expect(c.messages[2]!.replyTo).toBeUndefined();
  });
  it('keeps emoji reactions with their author', () => {
    const reactions = [{ type: 'emoji', count: 1, emoji: '❤', recent: [{ from: 'B', from_id: 'u2', date: '' }] },
                       { type: 'custom_emoji', count: 1, document_id: 'x', recent: [{ from: 'B' }] }];
    expect(parseTelegram(tg([t(1, U, 'A', { reactions })])).messages[0]!.reactions).toEqual([{ emoji: '❤', from: 'B' }]);
  });
  it('drops service messages', () => {
    const c = parseTelegram(tg([{ id: 1, type: 'service', date_unixtime: String(U), actor: 'A', action: 'pin_message', text: '', text_entities: [] }, t(2, U, 'A')]));
    expect(c.messages).toHaveLength(1);
  });
  it('names deleted accounts', () => {
    expect(parseTelegram(tg([t(1, U, null as unknown as string)])).messages[0]!.sender).toBe('Deleted account');
  });
  it('sorts messages by time and participants by name', () => {
    const c = parseTelegram(tg([t(2, U + 5, 'Zoe'), t(1, U, 'Anna')]));
    expect(c.messages.map((m) => m.sender)).toEqual(['Anna', 'Zoe']);
    expect(c.participants).toEqual(['Anna', 'Zoe']);
  });
  it('rejects invalid input', () => {
    expect(() => parseTelegram('{oops')).toThrow(/not valid JSON/);
    expect(() => parseTelegram('<!DOCTYPE html><html>')).toThrow(/Machine-readable JSON/);
    expect(() => parseTelegram('{"name":"A"}')).toThrow(ParseError);
    expect(() => parseTelegram(tg([t(1, Number.NaN, 'A')]))).toThrow(/date_unixtime/);
  });
  it('rejects messages entries that are not objects', () => {
    expect(() => parseTelegram(tg([t(1, U, 'A'), null as unknown as object]))).toThrow(/index 1/);
    expect(() => parseTelegram(tg(['x' as unknown as object]))).toThrow(ParseError);
    expect(() => parseTelegram(tg([[] as unknown as object]))).toThrow(ParseError);
  });
  it('rejects a missing or non-string chat name', () => {
    expect(() => parseTelegram('{"messages":[]}')).toThrow(/name/);
    expect(() => parseTelegram('{"name":5,"messages":[]}')).toThrow(ParseError);
  });
  it.each([
    ['text_entities not an array', { text_entities: {} }, /index 0.*text_entities/],
    ['text_entities element null', { text_entities: [null] }, /index 0.*text_entities\[0\]/],
    ['text_entities text not a string', { text_entities: [{ type: 'plain', text: 5 }] }, /text_entities\[0\]\.text/],
    ['reactions an object', { reactions: {} }, /index 0.*reactions/],
    ['reactions a string', { reactions: 'abc' }, /index 0.*reactions/],
    ['reactions element null', { reactions: [null] }, /reactions\[0\]/],
    ['recent not an array', { reactions: [{ type: 'emoji', emoji: 'x', recent: {} }] }, /recent/],
    ['recent element null', { reactions: [{ type: 'emoji', emoji: 'x', recent: [null] }] }, /recent\[0\]/],
    ['non-integer id', { id: 'a' }, /index 0.*id/],
    ['non-integer reply_to_message_id', { reply_to_message_id: 'a' }, /index 0.*reply_to_message_id/],
    ['null date_unixtime', { date_unixtime: null }, /index 0.*date_unixtime/],
    ['empty date_unixtime', { date_unixtime: '' }, /index 0.*date_unixtime/],
  ])('rejects malformed nested field: %s', (_n, extra, re) => {
    expect(() => parseTelegram(tg([t(1, U, 'A', extra)]))).toThrow(re);
    expect(() => parseTelegram(tg([t(1, U, 'A', extra)]))).toThrow(ParseError);
  });
  it('rejects out-of-range or malformed date_unixtime', () => {
    for (const bad of ['1000000000000000', '1e9', ' 5', '0x10', '1.5', '-', 1e15]) {
      expect(() => parseTelegram(tg([t(1, bad as unknown as number, 'A')])), String(bad)).toThrow(ParseError);
    }
  });
  it('rejects invalid voice durations', () => {
    for (const bad of [-500, Number.NaN, '12']) {
      expect(() => parseTelegram(tg([t(1, U, 'A', { media_type: 'voice_message', duration_seconds: bad })]))).toThrow(/duration_seconds/);
    }
  });
  it('names ParseError', () => {
    expect(new ParseError('x').name).toBe('ParseError');
  });
});
