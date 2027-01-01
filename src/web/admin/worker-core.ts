import { ParseError } from '../../core/model.ts';
import type { App, ChatExport, ChatKind } from '../../core/model.ts';
import { parseTelegram } from '../../core/parse/telegram.ts';
import { parseWhatsApp } from '../../core/parse/whatsapp.ts';
import { parseWhatsAppTxt } from '../../core/parse/whatsapp-txt.ts';
import type { YearStats } from '../../core/stats/types.ts';
import type { Names } from './names.ts';
import { buildYear, coverage, yearsIn } from './years.ts';
import type { BuiltYear } from './years.ts';

export type WorkerRequest =
  | { op: 'parse'; app: App; text: string }
  | { op: 'build'; year: number; kind: ChatKind; fullYear: boolean; names: Names; title: string; previous?: YearStats };

export type WorkerError = 'parse' | 'wrong_app' | 'empty_year' | 'empty_name' | 'no_export';

export type WorkerResponse =
  | {
      ok: true;
      op: 'parse';
      participants: string[];
      years: number[];
      ambiguousDates: boolean;
      coverage: Record<number, { first: string; last: string; guess: boolean }>;
    }
  | { ok: true; op: 'build'; built: BuiltYear }
  | { ok: false; error: WorkerError; detail: string };

// WhatsApp Web exports Markdown, which starts with a title; the phone app exports plain text.
// The admin parses the former with the literal owner name 'Tu' and maps it in the rename step.
const parsers: Record<App, (text: string) => ChatExport> = {
  telegram: parseTelegram,
  whatsapp: (t) => (/^\s*# /.test(t) ? parseWhatsApp(t, 'Tu') : parseWhatsAppTxt(t)),
};

const fail = (error: WorkerError, e: unknown): WorkerResponse => ({
  ok: false,
  error,
  detail: e instanceof Error ? e.message : String(e),
});

export function createWorkerCore(): (req: WorkerRequest) => WorkerResponse {
  let chat: ChatExport | undefined;
  return (req) => {
    if (req.op === 'parse') {
      try {
        chat = parsers[req.app](req.text);
      } catch (e) {
        chat = undefined;
        if (!(e instanceof ParseError)) throw e;
        const other: App = req.app === 'telegram' ? 'whatsapp' : 'telegram';
        try {
          parsers[other](req.text);
          return fail('wrong_app', e);
        } catch (e2) {
          if (!(e2 instanceof ParseError)) throw e2;
          return fail('parse', e);
        }
      }
      const years = yearsIn(chat);
      const cov = Object.fromEntries(years.map((y) => [y, coverage(chat!, y)]));
      return { ok: true, op: 'parse', participants: chat.participants, years, ambiguousDates: chat.ambiguousDates === true, coverage: cov };
    }
    if (!chat) return fail('no_export', 'no export parsed yet');
    try {
      return { ok: true, op: 'build', built: buildYear(chat, req) };
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      return fail(e.message.startsWith('empty name:') ? 'empty_name' : 'empty_year', e);
    }
  };
}
