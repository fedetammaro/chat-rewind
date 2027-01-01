import { describe, expect, it } from 'vitest';
import { ParseError } from '../../../src/core/model';
import { parseWhatsAppTxt } from '../../../src/core/parse/whatsapp-txt';
import { romeToInstant } from '../../../src/core/time';

const L = '\u200e'; // left-to-right mark
const parse = (...lines: string[]) => parseWhatsAppTxt(lines.join('\n'));
const brief = (...lines: string[]) => parse(...lines).messages.map((m) => [m.sender, m.text, ...(m.media ? [m.media] : [])]);
const android = (...texts: string[]) => brief(...texts.map((t) => `14/03/26, 09:41 - Anna: ${t}`));
const iphone = (...texts: string[]) => brief(...texts.map((t) => `[14/03/26, 09:41:05] Anna: ${t}`));

describe('parseWhatsAppTxt', () => {
  it('reads an Android export, dropping system lines and joining multi-line messages', () => {
    const chat = parse(
      '14/03/26, 09:40 - I messaggi e le chiamate sono crittografati end-to-end. Solo le persone in questa chat possono leggerne il contenuto.',
      '14/03/26, 09:41 - Anna: Ciao: come va?', 'Tutto bene?', '', 'Fammi sapere',
      '14/03/26, 21:05 - Marco Blu: Sì',
      '15/03/26, 08:00 - Il tuo codice di sicurezza con Anna è cambiato. Tocca per saperne di più.',
      '',
    );
    expect(chat).toEqual({
      app: 'whatsapp', title: '', participants: ['Anna', 'Marco Blu'],
      messages: [
        { ts: romeToInstant(2026, 3, 14, 9, 41), sender: 'Anna', text: 'Ciao: come va?\nTutto bene?\n\nFammi sapere' },
        { ts: romeToInstant(2026, 3, 14, 21, 5), sender: 'Marco Blu', text: 'Sì' },
      ],
    });
  });

  it('reads an iPhone export with seconds, dropping text marked as written by WhatsApp', () => {
    const chat = parse(
      `\uFEFF[14/03/26, 09:40:00] Gruppo: ${L}I messaggi e le chiamate sono crittografati end-to-end.`,
      '[14/03/26, 09:41:05] Anna: Ciao', `${L}[14/03/26, 09:41:07] Marco: ${L}immagine omessa`,
      `[14/03/26, 09:42:00] Gruppo: ${L}Anna ha aggiunto Luca`,
    );
    expect(chat.messages).toEqual([
      { ts: romeToInstant(2026, 3, 14, 9, 41) + 5000, sender: 'Anna', text: 'Ciao' },
      { ts: romeToInstant(2026, 3, 14, 9, 41) + 7000, sender: 'Marco', text: '', media: 'photo' },
    ]);
    expect(chat.participants).toEqual(['Anna', 'Marco']);
  });

  it.each([
    ['14/03/26, 09:41 - A: x', 9], ['14/03/2026 09:41 - A: x', 9], ['14.03.26, 09:41 - A: x', 9], ['2026-03-14, 21:41 - A: x', 21],
    ['3/14/26, 9:41 AM - A: x', 9], ['3/14/26, 9:41\u202fPM - A: x', 21], ['14/3/26, 12:41 a. m. - A: x', 0], ['3/14/26, 12:41 pm - A: x', 12],
    ['[3/14/26, 9:41:00\u202fPM] A: x', 21], ['[14/03/2026, 09.41.00] A: x', 9],
  ])('reads the date and time of %j', (line, hour) => {
    expect(parse(line).messages[0]!.ts).toBe(romeToInstant(2026, 3, 14, hour, 41));
  });

  describe('date order', () => {
    const days = (...dates: string[]) => {
      const c = parse(...dates.map((d) => `${d}, 10:00 - A: x`));
      return { days: c.messages.map((m) => new Date(m.ts).toISOString().slice(5, 10)), ambiguous: c.ambiguousDates };
    };
    it('follows any number above 12', () => {
      expect(days('3/4/26', '3/20/26')).toEqual({ days: ['03-04', '03-20'], ambiguous: undefined });
      expect(days('3/4/26', '20/4/26')).toEqual({ days: ['04-03', '04-20'], ambiguous: undefined });
    });
    it('otherwise keeps the messages in chronological order', () => {
      expect(days('1/2/26', '1/9/26', '2/3/26')).toEqual({ days: ['01-02', '01-09', '02-03'], ambiguous: undefined });
      expect(days('1/2/26', '9/2/26', '3/3/26')).toEqual({ days: ['02-01', '02-09', '03-03'], ambiguous: undefined });
    });
    it('reads the day first and says so when nothing decides', () => {
      expect(days('3/4/26', '5/6/26')).toEqual({ days: ['04-03', '06-05'], ambiguous: true });
    });
    it('sees no doubt when both readings are the same day', () => {
      expect(days('4/4/26')).toEqual({ days: ['04-04'], ambiguous: undefined });
    });
    it('refuses dates that fit no order', () => {
      expect(() => days('14/3/26', '3/14/26')).toThrow(ParseError);
      expect(() => days('31/2/26')).toThrow(/line 1/);
    });
  });

  it('counts Android media, with a caption on the next lines', () => {
    expect(android('<Media omessi>', '<Media omitted>', `${L}IMG-20260314-WA0003.jpg (file allegato)\nche vista`, 'VID-20260314-WA0004.mp4 (file attached)',
      'PTT-20260314-WA0005.opus (file allegato)', 'STK-20260314-WA0006.webp (file allegato)', 'Bolletta marzo.pdf (file allegato)', 'Luca.vcf (file allegato)',
    )).toEqual([
      ['Anna', '', 'other'], ['Anna', '', 'other'], ['Anna', 'che vista', 'photo'], ['Anna', '', 'video'],
      ['Anna', '', 'voice'], ['Anna', '', 'sticker'], ['Anna', '', 'file'], ['Anna', '', 'other'],
    ]);
  });

  it('counts iPhone media, with a caption before the attachment', () => {
    expect(iphone(`${L}<allegato: 00000012-PHOTO-2026-03-14-13-02-44.jpg>`, `che vista ${L}<attached: 00000013-VIDEO-2026-03-14-13-02-44.mp4>`,
      `${L}<allegato: 00000014-AUDIO-2026-03-14-13-02-44.opus>`, `${L}<allegato: 00000015-STICKER-2026-03-14-13-02-44.webp>`,
      `${L}messaggio vocale omesso`, `${L}audio omitted`, `${L}GIF omitted`, `${L}sticker omitted`,
      `Bolletta.pdf • ${L}3 pagine ${L}documento omesso`, `${L}<immagine omessa>`,
    )).toEqual([
      ['Anna', '', 'photo'], ['Anna', 'che vista', 'video'], ['Anna', '', 'voice'], ['Anna', '', 'sticker'],
      ['Anna', '', 'voice'], ['Anna', '', 'voice'], ['Anna', '', 'gif'], ['Anna', '', 'sticker'], ['Anna', '', 'file'], ['Anna', '', 'photo'],
    ]);
  });

  it('drops deleted messages and removes the edited mark', () => {
    expect(android('Questo messaggio è stato eliminato', 'Hai eliminato questo messaggio', 'This message was deleted', 'You deleted this message.',
      'a domani <Questo messaggio è stato modificato>', 'see you <This message was edited>')).toEqual([['Anna', 'a domani'], ['Anna', 'see you']]);
    expect(iphone(`${L}This message was deleted.`, `ciao ${L}<Questo messaggio è stato modificato>`)).toEqual([['Anna', 'ciao']]);
  });

  it('does not take a group name with a colon for a sender, but keeps a nickname in quotes', () => {
    expect(brief(
      '14/03/26, 09:41 - Anna ha creato il gruppo "Cena: sabato"', '14/03/26, 09:41 - Anna changed the group name from “Cena” to “Cena: sabato”',
      '14/03/26, 09:42 - Mario "Jimmy" Rossi: eccomi',
    )).toEqual([['Mario "Jimmy" Rossi', 'eccomi']]);
  });

  it('keeps a line in the other layout as text', () => {
    expect(android('guarda\n[14/03/26, 09:41:05] Luca: ciao')).toEqual([['Anna', 'guarda\n[14/03/26, 09:41:05] Luca: ciao']]);
  });

  it('shows a message with no text as an attachment', () => expect(android('')).toEqual([['Anna', '', 'other']]));

  it.each(['', '{"messages": []}', '# Esportazione chat WhatsApp: Anna', 'ciao\n14/03/26, 09:41 - Anna: x', '<html>'])('refuses %j', (text) => {
    expect(() => parseWhatsAppTxt(text)).toThrow(ParseError);
  });
  it('refuses an impossible time, naming the line', () => {
    expect(() => parse('14/03/26, 09:41 - A: x', '14/03/26, 25:00 - A: x')).toThrow(/line 2/);
    expect(() => parse('3/14/26, 13:00 PM - A: x')).toThrow(/line 1/);
  });
});
