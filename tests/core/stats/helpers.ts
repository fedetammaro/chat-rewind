import type { App, ChatExport, Message } from '../../../src/core/model';
import type { LocalMessage } from '../../../src/core/stats/types';
import { romeParts, romeToInstant } from '../../../src/core/time';

/** `local` is 'YYYY-MM-DD HH:MM' in Rome time. */
export function m(local: string, sender: string, text = 'x', extra: Partial<Message> = {}): Message {
  const [y, mo, d, h, mi] = local.split(/[-: ]/).map(Number) as [number, number, number, number, number];
  return { ts: romeToInstant(y, mo, d, h, mi), sender, text, ...extra };
}

export function loc(ms: Message[]): LocalMessage[] {
  return ms.map((x) => ({ ...x, local: romeParts(x.ts) }));
}

export function chat(ms: Message[], app: App = 'telegram'): ChatExport {
  return { app, title: 'Test', participants: [...new Set(ms.map((x) => x.sender))].sort((a, b) => a.localeCompare(b, 'it')), messages: ms };
}
