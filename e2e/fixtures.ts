import { readFileSync } from 'node:fs';
import type { ChatExport, Message } from '../src/core/model.ts';

export interface State {
  baseURL: string;
  /** The same chats, created in Italian, on a server with APP_LANGUAGE=en. */
  englishURL: string;
  chats: Record<'waPrivate' | 'tgGroup' | 'longYear' | 'revoked' | 'empty' | 'unreadable', { id: string; slug: string; password: string }>;
}

export const ADMIN_PASSWORD = 'admin-e2e-pw';
export const ADMIN_PASSPHRASE = 'Passo Segreto Admin';

export const GROUP_MESSAGE = 'Grazie a tutti ❤️\n<b>Ci vediamo</b> nel 2027!';
/** Exactly 500 characters: a word with no break, then many lines, then a recognisable end. */
export const LONG_MESSAGE = `${'a'.repeat(120)}\n${'riga\n'.repeat(75)}`.padEnd(496, '.') + 'FINE';

export const STATE_PATH = new URL('./.state.json', import.meta.url);
export const readState = (): State => JSON.parse(readFileSync(STATE_PATH, 'utf8')) as State;

const DAY = 86_400_000;
const at = (year: number, month: number, day: number, hour: number, minute = 0): number =>
  Date.UTC(year, month - 1, day, hour, minute);

/** `days` consecutive days from `start`, each with `senders.length` messages an hour apart. */
function chatter(start: number, days: number, senders: string[], text: (day: number, i: number) => string): Message[] {
  const out: Message[] = [];
  for (let d = 0; d < days; d++) {
    senders.forEach((sender, i) => out.push({ ts: start + d * DAY + i * 3_600_000, sender, text: text(d, i) }));
  }
  return out;
}

/** WhatsApp one-on-one: 2025 from 10 Jan, 2026 from 3 Feb. */
export function waPrivateExport(): ChatExport {
  const who = ['Federico', 'Marco'];
  const messages = [
    ...chatter(at(2025, 1, 10, 9), 40, who, (d, i) => `ciao ${i} giorno ${d} pizza`),
    ...chatter(at(2025, 6, 1, 18), 20, who, (d) => `che bella giornata ${d} 😂`),
    ...chatter(at(2026, 2, 3, 9), 60, who, (d, i) => `partita ${d} ${i} pizza`),
    ...chatter(at(2026, 5, 1, 21), 30, who, (d) => `stasera si esce ${d} 🍕`),
  ];
  return { app: 'whatsapp', title: 'Marco', participants: [...who].sort((a, b) => a.localeCompare(b, 'it')), messages };
}

/** Telegram group of 4 in 2026, with reactions, voice notes, stickers and replies. */
export function tgGroupExport(): ChatExport {
  const who = ['Anna', 'Federico', 'Giulia', 'Marco'];
  const messages = chatter(at(2026, 1, 5, 8), 90, who, (d, i) => `messaggio ${d} di ${who[i]} weekend ❤️`);
  messages.forEach((m, n) => {
    if (n % 7 === 0) { m.media = 'voice'; m.voiceSeconds = 5 + (n % 40); m.text = ''; }
    else if (n % 11 === 0) { m.media = 'sticker'; m.stickerEmoji = '😂'; m.text = ''; }
    if (n % 5 === 0) m.replyTo = who[(n + 1) % who.length]!;
    if (n % 3 === 0) m.reactions = [{ emoji: '❤️', from: who[(n + 2) % who.length]! }];
  });
  return { app: 'telegram', title: 'Gruppo Calcetto', participants: who, messages };
}

/** WhatsApp one-on-one with a long first message in each of the 12 months of 2026. */
export function longYearExport(): ChatExport {
  const who = ['Anna', 'Luca'];
  const long = 'Questo è un messaggio molto lungo che continua per parecchie righe e racconta una storia intera, con tutti i dettagli del caso. '.repeat(5).trim();
  const messages = Array.from({ length: 12 }, (_, m) => [
    { ts: at(2026, m + 1, 1, 9), sender: 'Anna', text: `${long} (${m + 1})` },
    { ts: at(2026, m + 1, 1, 10), sender: 'Luca', text: 'ok' },
  ]).flat();
  return { app: 'whatsapp', title: 'Luca', participants: who, messages };
}
