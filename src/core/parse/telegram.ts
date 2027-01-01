import { ParseError } from '../model';
import type { ChatExport, MediaKind, Message, Reaction } from '../model';

interface RawMessage {
  id?: unknown;
  type?: unknown;
  date_unixtime?: unknown;
  from?: unknown;
  text_entities?: unknown;
  photo?: unknown;
  file?: unknown;
  media_type?: unknown;
  duration_seconds?: unknown;
  sticker_emoji?: unknown;
  reply_to_message_id?: unknown;
  reactions?: unknown;
}

const DELETED = 'Deleted account';

function mediaKind(m: RawMessage): MediaKind | undefined {
  if (m.photo !== undefined) return 'photo';
  switch (m.media_type) {
    case 'voice_message': return 'voice';
    case 'sticker': return 'sticker';
    case 'animation': return 'gif';
    case 'video_file':
    case 'video_message': return 'video';
    case undefined: return m.file !== undefined ? 'file' : undefined;
    default: return 'file';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Absent means empty; anything else that is not an array is a malformed export.
function listOf(v: unknown, where: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ParseError(`Invalid ${where}: expected an array.`);
  return v;
}

function objectAt(v: unknown, where: string): Record<string, unknown> {
  if (!isObject(v)) throw new ParseError(`Invalid ${where}: expected an object.`);
  return v;
}

function textOf(m: RawMessage, at: string): string {
  return listOf(m.text_entities, `${at} text_entities`)
    .map((e, j) => {
      const text = objectAt(e, `${at} text_entities[${j}]`).text;
      if (typeof text !== 'string') throw new ParseError(`Invalid ${at} text_entities[${j}].text: expected a string.`);
      return text;
    })
    .join('');
}

function reactionsOf(m: RawMessage, at: string): Reaction[] {
  const out: Reaction[] = [];
  listOf(m.reactions, `${at} reactions`).forEach((raw, j) => {
    const r = objectAt(raw, `${at} reactions[${j}]`);
    const recent = listOf(r.recent, `${at} reactions[${j}].recent`);
    if (r.type !== 'emoji' || typeof r.emoji !== 'string') return;
    recent.forEach((raw2, k) => {
      const p = objectAt(raw2, `${at} reactions[${j}].recent[${k}]`);
      if (typeof p.from === 'string') out.push({ emoji: r.emoji as string, from: p.from });
    });
  });
  return out;
}

export function parseTelegram(json: string): ChatExport {
  if (json.trimStart().startsWith('<')) {
    throw new ParseError('This looks like HTML. Export as Machine-readable JSON from Telegram Desktop.');
  }
  let data: { name?: unknown; messages?: unknown };
  try {
    data = JSON.parse(json) as typeof data;
  } catch {
    throw new ParseError('The file is not valid JSON.');
  }
  if (typeof data !== 'object' || data === null || !Array.isArray(data.messages)) {
    throw new ParseError('Not a Telegram export: "messages" array is missing.');
  }
  if (typeof data.name !== 'string') throw new ParseError('Not a Telegram export: "name" is missing.');
  const raw = (data.messages as unknown[]).flatMap((e, i) => {
    const m = objectAt(e, `message entry at index ${i}`) as RawMessage;
    return m.type === 'message' ? [{ m, at: `message at index ${i}` }] : [];
  });

  const sender = (m: RawMessage): string => (typeof m.from === 'string' ? m.from : DELETED);
  const senderById = new Map<number, string>();
  for (const { m, at } of raw) {
    if (!Number.isInteger(m.id)) throw new ParseError(`Invalid ${at} id: expected an integer.`);
    senderById.set(m.id as number, sender(m));
  }

  const messages = raw.map(({ m, at }): Message => {
    if (typeof m.date_unixtime !== 'string' && typeof m.date_unixtime !== 'number') {
      throw new ParseError(`Invalid ${at} date_unixtime.`);
    }
    const raw = String(m.date_unixtime);
    const secs = Number(raw);
    // 12 digits keeps ts*1000 inside Date's range; the regex also rules out whitespace, exponents and hex
    if (!/^-?\d{1,12}$/.test(raw) || Number.isNaN(new Date(secs * 1000).getTime())) throw new ParseError(`Invalid ${at} date_unixtime.`);
    const msg: Message = { ts: secs * 1000, sender: sender(m), text: textOf(m, at) };
    const media = mediaKind(m);
    if (media) msg.media = media;
    if (media === 'voice' && m.duration_seconds !== undefined) {
      if (typeof m.duration_seconds !== 'number' || !Number.isFinite(m.duration_seconds) || m.duration_seconds < 0) throw new ParseError(`Invalid ${at} duration_seconds.`);
      msg.voiceSeconds = m.duration_seconds;
    }
    if (media === 'sticker' && typeof m.sticker_emoji === 'string') msg.stickerEmoji = m.sticker_emoji;
    if (m.reply_to_message_id !== undefined) {
      if (!Number.isInteger(m.reply_to_message_id)) throw new ParseError(`Invalid ${at} reply_to_message_id: expected an integer.`);
      const replyTo = senderById.get(m.reply_to_message_id as number);
      if (replyTo !== undefined) msg.replyTo = replyTo;
    }
    const reactions = reactionsOf(m, at);
    if (reactions.length > 0) msg.reactions = reactions;
    return msg;
  });
  messages.sort((a, b) => a.ts - b.ts);

  const participants = [...new Set(messages.map((m) => m.sender))].sort((a, b) => a.localeCompare(b, 'it'));
  return { app: 'telegram', title: data.name, participants, messages };
}
