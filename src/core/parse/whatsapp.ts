import { ParseError } from '../model';
import type { ChatExport, MediaKind, Message } from '../model';
import { romeToInstant } from '../time';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const HEADER = /^# .+?: (.+)$/;
const DAY = new RegExp(`^## (${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})$`);
const MESSAGE = /^\[(\d{1,2}):(\d{2}) (AM|PM)\] \*\*(.+?):\*\*(?: (.*))?$/;
const QUOTE = /^> _(.+?): .*_$/;
const PLACEHOLDER = /^\[([A-ZÀ-Ý][\p{L} ]*)\](?:[ \n](.*))?$/su;

export const DELETED: ReadonlySet<string> = new Set([
  'Questo messaggio è stato eliminato',
  'Hai eliminato questo messaggio',
  'This message was deleted',
  'You deleted this message',
]);

// shortcut: labels beyond Immagine/Sticker/Messaggio vocale are unverified guesses; extend the map when a real export shows them
const MEDIA: Record<string, MediaKind> = {
  Immagine: 'photo',
  Video: 'video',
  'Messaggio vocale': 'voice',
  Audio: 'voice',
  Sticker: 'sticker',
  GIF: 'gif',
  Documento: 'file',
};

interface Draft {
  ts: number;
  sender: string;
  replyTo?: string;
  lines: string[];
}

/** `---` ends a message only before a day header or EOF; a day header always does. */
function isBoundary(rows: string[], i: number): boolean {
  const row = rows[i]!;
  if (DAY.test(row.trimEnd())) return true;
  if (row.trimEnd() !== '---') return false;
  let j = i + 1;
  while (j < rows.length && rows[j]!.trim() === '') j++;
  return j === rows.length || DAY.test(rows[j]!.trimEnd());
}

export function parseWhatsApp(md: string, ownerName: string): ChatExport {
  const owner = ownerName.trim();
  if (owner === '') throw new ParseError('Invalid owner name: must not be empty.');
  const ownerKey = owner.normalize('NFC').toLowerCase();
  const clashes = (name: string): boolean => name !== 'Tu' && name.normalize('NFC').toLowerCase() === ownerKey;
  const who = (name: string): string => (name === 'Tu' ? owner : name);

  const rows = md.replace(/^\uFEFF/, '').split(/\r?\n/);
  const first = rows.findIndex((r) => r.trim() !== '');
  const title = first < 0 ? null : HEADER.exec(rows[first]!)?.[1]!.trim();
  if (!title) throw new ParseError('Not a WhatsApp export: missing "# ... : <title>" header on the first line.');

  const messages: Message[] = [];
  let day: [number, number, number] | undefined;
  let cur: Draft | undefined;
  let preamble = true; // export-date lines sit between the title and the first separator

  const flush = (): void => {
    if (!cur) return;
    const { lines, ...head } = cur;
    cur = undefined;
    while (lines.length > 0 && lines.at(-1)!.trim() === '') lines.pop();
    const body = lines.join('\n');
    if (DELETED.has(body)) return;
    const m: Message = { ts: head.ts, sender: head.sender, text: body };
    if (head.replyTo !== undefined) m.replyTo = head.replyTo;
    const ph = PLACEHOLDER.exec(body);
    // unknown labels count as media only when the bracket is the whole first line
    if (ph && (Object.hasOwn(MEDIA, ph[1]!) || body.split('\n', 1)[0]!.trimEnd() === `[${ph[1]}]`)) {
      m.media = MEDIA[ph[1]!] ?? 'other';
      m.text = ph[2] ?? '';
    }
    messages.push(m);
  };

  for (let i = first + 1; i < rows.length; i++) {
    const row = rows[i]!;
    const at = `line ${i + 1}`;
    const open = cur !== undefined && !isBoundary(rows, i); // inside a message, only a real boundary is structural
    if (!open && row.trimEnd() === '---') { flush(); preamble = false; continue; }
    if (!open && row.startsWith('## ')) {
      flush();
      const d = DAY.exec(row.trimEnd());
      if (!d) throw new ParseError(`Unrecognized day header at ${at}: "${row}".`);
      preamble = false;
      day = [Number(d[3]), MONTHS.indexOf(d[1]!) + 1, Number(d[2])];
      try {
        romeToInstant(...day, 0, 0);
      } catch (e) {
        throw new ParseError(`Invalid date at ${at}: "${row}".`, { cause: e });
      }
      continue;
    }
    const msg = MESSAGE.exec(row);
    if (msg) {
      flush();
      if (!day) throw new ParseError(`Message at ${at} appears before any day header.`);
      const sender = msg[4]!.trim();
      if (sender === '') throw new ParseError(`Empty sender at ${at}.`);
      if (clashes(sender)) {
        throw new ParseError(`Owner name "${owner}" clashes with sender "${sender}" at ${at}: two people would merge.`);
      }
      const hour12 = Number(msg[1]);
      if (hour12 < 1 || hour12 > 12) throw new ParseError(`Invalid time at ${at}: hour must be 1-12.`);
      if (Number(msg[2]) > 59) throw new ParseError(`Invalid time at ${at}: minute must be 0-59.`);
      const ts = romeToInstant(...day, (hour12 % 12) + (msg[3] === 'PM' ? 12 : 0), Number(msg[2]));
      cur = { ts, sender: who(sender), lines: msg[5] === undefined ? [] : [msg[5]] };
      continue;
    }
    if (!cur) {
      if (row.trim() !== '' && !preamble) throw new ParseError(`Unrecognized line at ${at}: "${row}".`);
      continue;
    }
    const quote = QUOTE.exec(row);
    if (quote && cur.lines.length === 0 && cur.replyTo === undefined) {
      const quoted = quote[1]!.trim();
      if (clashes(quoted)) throw new ParseError(`Owner name "${owner}" clashes with quoted name "${quoted}" at ${at}: two people would merge.`);
      cur.replyTo = who(quoted);
    }
    else cur.lines.push(row);
  }
  flush();

  messages.sort((a, b) => a.ts - b.ts);
  const participants = [...new Set(messages.map((m) => m.sender))].sort((a, b) => a.localeCompare(b, 'it'));
  return { app: 'whatsapp', title, participants, messages };
}
