import { ParseError } from '../model';
import type { ChatExport, MediaKind, Message } from '../model';
import { romeToInstant } from '../time';
import { DELETED } from './whatsapp';

// The layouts come from https://github.com/Amberword/whatsapp-export-format, since WhatsApp documents none.
// Android: `14/03/26, 09:41 - Anna: text`. iPhone: `[14/03/26, 09:41:05] Anna: text`.
const WHEN = String.raw`(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4}),?\s(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s?([ap])\.?\s?m\.?)?`;
const ANDROID = new RegExp(`^${WHEN} - (.*)$`, 'i');
const IPHONE = new RegExp(String.raw`^\[${WHEN}\] (.*)$`, 'i');

const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g; // invisible direction marks
const LEADING_MARKS = /^[\ufeff\u200e\u200f]+/;
const WRITTEN_BY_WHATSAPP = '\u200e'; // iPhone puts it before the text that is not the sender's

const EDITED = /\s*<(?:Questo messaggio è stato modificato|This message was edited)\.?>$/;
const ANDROID_FILE = /^(.+\.\w{2,5}) \((?:file allegato|file attached)\)$/;
const IPHONE_FILE = /<(?:allegato|attached): ([^<>]+)>/g;

// Only some Italian labels are documented; the others follow the same pattern.
const OMITTED: Record<string, MediaKind> = {
  'media omessi': 'other', 'media omitted': 'other',
  'immagine omessa': 'photo', 'image omitted': 'photo',
  'video omesso': 'video', 'video omitted': 'video',
  'videomessaggio omesso': 'video', 'video note omitted': 'video',
  'audio omesso': 'voice', 'audio omitted': 'voice', 'messaggio vocale omesso': 'voice',
  'sticker omesso': 'sticker', 'sticker omitted': 'sticker',
  'gif omessa': 'gif', 'gif omitted': 'gif',
  'documento omesso': 'file', 'document omitted': 'file',
  'scheda contatto omessa': 'other', 'contact card omitted': 'other',
};

const FILE_KINDS: [RegExp, MediaKind][] = [
  [/(?:^|-)(?:STK|STICKER)-|\.webp$/i, 'sticker'],
  [/-GIF-|\.gif$/i, 'gif'],
  [/(?:^|-)(?:PTT|AUD|AUDIO)-|\.(?:opus|ogg|m4a|mp3|aac)$/i, 'voice'],
  [/(?:^|-)(?:VID|VIDEO)-|\.(?:mp4|3gp|mov)$/i, 'video'],
  [/(?:^|-)(?:IMG|PHOTO)-|\.(?:jpe?g|png|heic)$/i, 'photo'],
  [/\.vcf$/i, 'other'],
];
const fileKind = (name: string): MediaKind => FILE_KINDS.find(([re]) => re.test(name))?.[1] ?? 'file';

function omitted(line: string): MediaKind | undefined {
  const label = line.replace(MARKS, '').trim().replace(/^<(.+)>$/, '$1').toLowerCase();
  return Object.hasOwn(OMITTED, label) ? OMITTED[label] : undefined;
}

type Content = Pick<Message, 'text' | 'media'>;

/** What the sender wrote or attached; null for a deleted message or a text written by WhatsApp itself. */
function contentOf(raw: string, iphone: boolean): Content | null {
  const clean = (s: string): string => s.replace(MARKS, '').trim();
  const body = raw.replace(MARKS, (c) => (iphone ? c : '')).trim();
  if (DELETED.has(clean(body).replace(/\.$/, ''))) return null;
  const text = clean(body).replace(EDITED, '');

  if (iphone) {
    const files = [...body.matchAll(IPHONE_FILE)];
    if (files.length > 0) return { text: clean(body.replace(IPHONE_FILE, '')).replace(EDITED, ''), media: fileKind(files[0]![1]!) };
    // A document's name and page count come before its label.
    const label = omitted(body.slice(body.lastIndexOf(WRITTEN_BY_WHATSAPP) + 1));
    if (label !== undefined) return { text: '', media: label };
    if (body.startsWith(WRITTEN_BY_WHATSAPP)) return null;
  }
  const [first = '', ...rest] = text.split('\n');
  const file = ANDROID_FILE.exec(first);
  const media = file ? fileKind(file[1]!) : omitted(first);
  if (media !== undefined) return { text: rest.join('\n').trim(), media };
  return text === '' ? { text, media: 'other' } : { text };
}

/** Splits `Anna: text`; null for a system line. */
function splitSender(rest: string): { sender: string; text: string } | null {
  const m = /^(.+?):(?: (.*))?$/.exec(rest);
  if (!m) return null;
  const sender = m[1]!.replace(MARKS, '').trim();
  // `Anna created group "Dinner: Saturday"`: the colon belongs to a name still open in quotes.
  const count = (c: string): number => sender.split(c).length - 1;
  if (sender === '' || count('"') % 2 === 1 || count('“') !== count('”') || count('«') !== count('»')) return null;
  return { sender, text: m[2] ?? '' };
}

type DateParts = [a: number, b: number, c: number];
type Order = 'ymd' | 'dmy' | 'mdy';

const toYmd = ([a, b, c]: DateParts, order: Order): [number, number, number] => {
  if (order === 'ymd') return [a, b, c];
  const year = c < 100 ? 2000 + c : c;
  return order === 'dmy' ? [year, b, a] : [year, a, b];
};

/** The file never says whether 3/4 is 3 April or 4 March: it follows the phone's region. */
function dateOrder(dates: DateParts[]): { order: Order; ambiguous: boolean } {
  if (dates[0]![0] > 999) return { order: 'ymd', ambiguous: false };
  const sure = (order: Order): { order: Order; ambiguous: boolean } => ({ order, ambiguous: false });
  const dayFirst = dates.some(([a]) => a > 12);
  const monthFirst = dates.some(([, b]) => b > 12);
  if (dayFirst && monthFirst) throw new ParseError('Inconsistent dates: no day and month order fits them all.');
  if (dayFirst) return sure('dmy');
  if (monthFirst) return sure('mdy');
  // An export is chronological, so the right order goes back in time less.
  const stepsBack = (order: Order): number => {
    const days = dates.map((d) => { const [y, m, day] = toYmd(d, order); return y * 10_000 + m * 100 + day; });
    return days.filter((d, i) => i > 0 && d < days[i - 1]!).length;
  };
  const [dmy, mdy] = [stepsBack('dmy'), stepsBack('mdy')];
  if (dmy !== mdy) return sure(dmy < mdy ? 'dmy' : 'mdy');
  return { order: 'dmy', ambiguous: dates.some(([a, b]) => a !== b) };
}

interface Entry { line: number; date: DateParts; hour: number; minute: number; second: number; rest: string; more: string[] }

export function parseWhatsAppTxt(txt: string): ChatExport {
  const rows = txt.split(/\r?\n/);
  const first = rows.findIndex((r) => r.replace(LEADING_MARKS, '').trim() !== '');
  const layout = [ANDROID, IPHONE].find((re) => first >= 0 && re.test(rows[first]!.replace(LEADING_MARKS, '')));
  if (!layout) throw new ParseError('Not a WhatsApp export: the first line has no date, time and sender.');

  const entries: Entry[] = [];
  for (let i = first; i < rows.length; i++) {
    const m = layout.exec(rows[i]!.replace(LEADING_MARKS, ''));
    if (!m) { entries.at(-1)!.more.push(rows[i]!); continue; }
    const half = m[8]?.toLowerCase();
    const hour = Number(m[5]);
    const minute = Number(m[6]);
    const second = Number(m[7] ?? 0);
    if (minute > 59 || second > 59 || (half ? hour < 1 || hour > 12 : hour > 23)) throw new ParseError(`Invalid time at line ${i + 1}.`);
    entries.push({
      line: i + 1, date: [Number(m[1]), Number(m[3]), Number(m[4])],
      hour: half ? (hour % 12) + (half === 'p' ? 12 : 0) : hour, minute, second, rest: m[9]!, more: [],
    });
  }

  const { order, ambiguous } = dateOrder(entries.map((e) => e.date));
  const messages: Message[] = [];
  for (const e of entries) {
    let ts: number;
    try {
      ts = romeToInstant(...toYmd(e.date, order), e.hour, e.minute) + e.second * 1000;
    } catch (cause) {
      throw new ParseError(`Invalid date at line ${e.line}.`, { cause });
    }
    const split = splitSender(e.rest);
    const content = split && contentOf([split.text, ...e.more].join('\n'), layout === IPHONE);
    if (split && content) messages.push({ ts, sender: split.sender, ...content });
  }
  messages.sort((a, b) => a.ts - b.ts);
  const participants = [...new Set(messages.map((m) => m.sender))].sort((a, b) => a.localeCompare(b, 'it'));
  // The chat's name is in the file name, not in the text.
  return { app: 'whatsapp', title: '', participants, messages, ...(ambiguous && { ambiguousDates: true as const }) };
}
