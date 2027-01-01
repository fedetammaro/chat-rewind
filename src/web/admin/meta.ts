import type { App, ChatKind } from '../../core/model.ts';
import { DecryptError, decryptJson, encryptJson } from '../../core/crypto/envelope.ts';
import type { Names } from './names.ts';

export interface ChatMeta { v: 1; title: string; app: App; kind: ChatKind; password: string; names: Names }

/** Stored by `POST /chats` until the real meta can be written: its AAD needs the server-assigned chat id. */
export const PLACEHOLDER_META = 'cGxhY2Vob2xkZXI';

export const metaAad = (chatId: string): string => `${chatId}|meta`;

export const encodeMeta = (dataKey: CryptoKey, chatId: string, meta: ChatMeta): Promise<string> =>
  encryptJson(dataKey, meta, metaAad(chatId));

function isMeta(m: unknown): m is ChatMeta {
  if (typeof m !== 'object' || m === null) return false;
  const o = m as Record<string, unknown>;
  const names = o.names;
  return o.v === 1 && typeof o.title === 'string' && typeof o.password === 'string'
    && (o.app === 'telegram' || o.app === 'whatsapp') && (o.kind === 'private' || o.kind === 'group')
    && typeof names === 'object' && names !== null && !Array.isArray(names)
    && Object.values(names).every((v) => typeof v === 'string');
}

export async function decodeMeta(dataKey: CryptoKey, chatId: string, blob: string): Promise<ChatMeta> {
  const meta = await decryptJson<unknown>(dataKey, blob, metaAad(chatId));
  if (!isMeta(meta)) throw new DecryptError('Chat meta has an unexpected shape');
  return meta;
}
