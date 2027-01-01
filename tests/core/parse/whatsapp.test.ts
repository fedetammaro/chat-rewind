import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ParseError } from '../../../src/core/model';
import { parseWhatsApp } from '../../../src/core/parse/whatsapp';
import { romeToInstant } from '../../../src/core/time';

const md = readFileSync(new URL('../../fixtures/whatsapp-basic.md', import.meta.url), 'utf8');
const c = parseWhatsApp(md, 'Federico');
const at = (h: number, min: number) => {
  const m = c.messages.find((x) => x.ts === romeToInstant(2026, 1, 1, h, min));
  if (!m) throw new Error(`no message at ${h}:${min}`);
  return m;
};
const H = '# Esportazione chat WhatsApp: A\n';

describe('parseWhatsApp', () => {
  it('reads title and maps Tu to the owner', () => {
    expect(c.app).toBe('whatsapp');
    expect(c.title).toBe('Anna');
    expect(c.participants).toEqual(['Anna', 'Federico']);
  });
  it('converts 12-hour times in Rome', () => {
    expect(c.messages[0]!.ts).toBe(romeToInstant(2026, 1, 1, 0, 3));
    expect(c.messages[2]!.ts).toBe(romeToInstant(2026, 1, 1, 12, 30));
    expect(c.messages.at(-1)!.ts).toBe(romeToInstant(2026, 12, 31, 23, 59));
  });
  it('strips quotes and records the replied-to sender', () => {
    expect(c.messages[1]).toMatchObject({ sender: 'Federico', replyTo: 'Anna', text: 'Auguri!\nanche a te' });
    expect(at(13, 21)).toMatchObject({ text: 'ahah', replyTo: 'Federico' });
  });
  it('maps media placeholders and keeps captions', () => {
    expect(at(12, 30)).toMatchObject({ media: 'photo', text: 'guarda qua' });
    expect(at(13, 16)).toMatchObject({ media: 'voice', text: '' });
    expect(at(13, 16).voiceSeconds).toBeUndefined();
    expect(at(13, 17).media).toBe('sticker');
    expect(at(13, 18).media).toBe('other');
    expect(at(13, 19)).toMatchObject({ text: '[ot] boh' });
    expect(at(13, 19).media).toBeUndefined();
  });
  it('drops deleted-message placeholders', () => {
    expect(c.messages.some((m) => m.text.includes('eliminato'))).toBe(false);
    expect(c.messages).toHaveLength(9);
  });
  it('rejects malformed exports', () => {
    expect(() => parseWhatsApp('', 'F')).toThrow(ParseError);
    expect(() => parseWhatsApp('hello', 'F')).toThrow(/header/);
    expect(() => parseWhatsApp(H + '[1:00 PM] **A:** x', 'F')).toThrow(/before any day/);
    expect(() => parseWhatsApp(H + '## Foo 1, 2026', 'F')).toThrow(/day header/);
    expect(() => parseWhatsApp(md, '  ')).toThrow(/owner name/);
  });
  it('rejects out-of-range times and empty senders with the line number', () => {
    const day = H + '## January 1, 2026\n';
    expect(() => parseWhatsApp(day + '[13:00 PM] **A:** x', 'F')).toThrow(/line 3/);
    expect(() => parseWhatsApp(day + '[1:00 PM] ** :** x', 'F')).toThrow(/sender.*line 3/);
  });
  it('trims sender names', () => {
    const r = parseWhatsApp(H + '## January 1, 2026\n[1:00 PM] ** Bea :** x', 'F');
    expect(r.messages[0]!.sender).toBe('Bea');
  });
  it('rejects stray lines when no message is open', () => {
    const day = H + '## January 1, 2026\n';
    expect(() => parseWhatsApp(day + '[1:00 PM] A: x', 'F')).toThrow(/line 3/);
    // '---' followed by a non-day line is message text now, so strayness is checked after a real separator
    expect(() => parseWhatsApp(day + '[1:00 PM] **A:** x\n---\n\n## January 2, 2026\nstray', 'F')).toThrow(/line 7/);
    expect(parseWhatsApp(H + 'Data di esportazione: x\n\n---\n' + day.slice(H.length) + '[1:00 PM] **A:** x', 'F').messages).toHaveLength(1);
  });
  it('rejects impossible dates and minutes', () => {
    expect(() => parseWhatsApp(H + '## February 31, 2026', 'F')).toThrow(/line 2/);
    expect(() => parseWhatsApp(H + '## January 0, 2026', 'F')).toThrow(/line 2/);
    expect(() => parseWhatsApp(H + '## January 1, 2026\n[1:75 PM] **A:** x', 'F')).toThrow(/line 3/);
  });
  it('keeps a caption on the line after a placeholder', () => {
    const r = parseWhatsApp(H + '## January 1, 2026\n[1:00 PM] **A:** [Immagine]\ncaption', 'F');
    expect(r.messages[0]).toMatchObject({ media: 'photo', text: 'caption' });
  });
  it('keeps the original error as cause', () => {
    try {
      parseWhatsApp(H + '## February 31, 2026', 'F');
    } catch (e) {
      expect((e as Error).cause).toBeInstanceOf(RangeError);
    }
    expect.assertions(1);
  });
  it('tolerates a BOM and trailing spaces on separators', () => {
    const r = parseWhatsApp('﻿' + H + '## January 1, 2026\n[1:00 PM] **A:** x\n---  \n## January 2, 2026\n[1:00 PM] **A:** y', 'F');
    expect(r.messages).toHaveLength(2);
  });
  it('treats --- and ## lines inside a message as text', () => {
    const md = `${H}\n---\n\n## January 1, 2026\n\n[10:00 AM] **A:** intro\n---\n## not a date\nfine\n\n[10:01 AM] **B:** ok\n\n---\n`;
    const x = parseWhatsApp(md, 'Me');
    expect(x.messages.map((m) => m.text)).toEqual(['intro\n---\n## not a date\nfine', 'ok']);
  });
  it('keeps a real trailing separator and still rejects bad day headers outside messages', () => {
    expect(parseWhatsApp(`${H}\n## January 1, 2026\n[10:00 AM] **A:** hi\n\n---\n`, 'Me').messages.map((x) => x.text)).toEqual(['hi']);
    expect(() => parseWhatsApp(`${H}\n## Nope`, 'Me')).toThrow(/Unrecognized day header/);
  });
  it('rejects an owner name that clashes with a name that is only quoted', () => {
    const day = H + '## January 1, 2026\n[1:00 PM] **Anna:** a\n';
    const quoted = day + '[1:01 PM] **Anna:**\n> _Federico: hello_\nreply';
    expect(() => parseWhatsApp(quoted, 'Federico')).toThrow(ParseError);
    expect(() => parseWhatsApp(quoted, 'Federico')).toThrow(/clash.*line 5/);
    expect(parseWhatsApp(day + '[1:01 PM] **Anna:**\n> _Tu: hello_\nreply', 'Federico').messages[1]!.replyTo).toBe('Federico');
  });
  it('compares owner clashes after Unicode NFC normalization', () => {
    const day = H + '## January 1, 2026\n[1:00 PM] **Tu:** a\n';
    const nfd = 'Nicolo\u0300';
    expect(() => parseWhatsApp(day + `[1:01 PM] **${nfd}:** b`, 'Nicol\u00f2')).toThrow(/clash/);
    expect(() => parseWhatsApp(day + `[1:01 PM] **Anna:**\n> _${nfd}: x_\nr`, 'Nicol\u00f2')).toThrow(/clash/);
  });
  it('rejects a clash when the owner name has surrounding spaces', () => {
    const day = H + '## January 1, 2026\n[1:00 PM] **Tu:** a\n';
    expect(() => parseWhatsApp(day + '[1:01 PM] **Federico:** b', ' Federico ')).toThrow(ParseError);
  });
  it('treats a trailing-space bracket-only body as media', () => {
    expect(parseWhatsApp(H + '## January 1, 2026\n[1:00 PM] **A:** [Posizione] ', 'Me').messages[0]).toMatchObject({ media: 'other', text: '' });
  });
  it('rejects an owner name that clashes with another sender', () => {
    const day = H + '## January 1, 2026\n[1:00 PM] **Tu:** a\n';
    expect(() => parseWhatsApp(day + '[1:01 PM] **Federico:** b', 'Federico')).toThrow(ParseError);
    expect(() => parseWhatsApp(day + '[1:01 PM] **Federico:** b', 'Federico')).toThrow(/clash.*line 4/);
    expect(() => parseWhatsApp(day + '[1:01 PM] **federico:** b', 'FEDERICO')).toThrow(/clash/);
    expect(parseWhatsApp(day + '[1:01 PM] **Anna:** b', 'Federico').participants).toEqual(['Anna', 'Federico']);
  });
  it('treats an unknown [Word] prefix followed by text as plain text', () => {
    const one = (body: string) => parseWhatsApp(H + '## January 1, 2026\n[1:00 PM] **A:** ' + body, 'F').messages[0]!;
    expect(one('[Anna] ciao')).toMatchObject({ text: '[Anna] ciao' });
    expect(one('[Anna] ciao').media).toBeUndefined();
    expect(one('[Posizione]')).toMatchObject({ media: 'other', text: '' });
    expect(one('[Immagine] didascalia')).toMatchObject({ media: 'photo', text: 'didascalia' });
    expect(one('[ot] boh')).toMatchObject({ text: '[ot] boh' });
  });
  it('accepts day headers with trailing spaces', () => {
    const d = H + '## January 1, 2026\n';
    const inside = parseWhatsApp(d + '[1:00 PM] **A:** x\n## January 2, 2026   \n[1:00 PM] **A:** y', 'F');
    expect(inside.messages.map((m) => [m.ts, m.text])).toEqual([[romeToInstant(2026, 1, 1, 13, 0), 'x'], [romeToInstant(2026, 1, 2, 13, 0), 'y']]);
    expect(parseWhatsApp(H + '## January 2, 2026  \n[1:00 PM] **A:** y', 'F').messages[0]!.ts).toBe(romeToInstant(2026, 1, 2, 13, 0));
  });
});
