import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWorkerCore } from '../../../src/web/admin/worker-core.ts';

const fx = (n: string): string => readFileSync(new URL(`../../fixtures/${n}`, import.meta.url), 'utf8');
const base = { op: 'build', year: 2026, kind: 'group', fullYear: true, names: {}, title: 'T' } as const;

describe('worker core', () => {
  it('parses a WhatsApp export with owner "Tu"', () => {
    const r = createWorkerCore()({ op: 'parse', app: 'whatsapp', text: fx('whatsapp-year.md') });
    expect(r).toMatchObject({ ok: true, op: 'parse', years: [2027, 2026, 2025] });
    if (r.ok && r.op === 'parse') expect(r.participants).toEqual(expect.arrayContaining(['Tu', 'Chiara']));
  });

  it('reads the .txt from the phone app, and builds a year from it', () => {
    const core = createWorkerCore();
    expect(core({ op: 'parse', app: 'whatsapp', text: fx('whatsapp-android.txt') })).toMatchObject({
      ok: true, op: 'parse', years: [2026, 2025], participants: ['Chiara', 'Federico'], ambiguousDates: false,
    });
    const r = core({ op: 'build', year: 2026, kind: 'private', fullYear: true, names: {}, title: 'Chiara' });
    expect(r).toMatchObject({ ok: true, built: { stats: { title: 'Chiara', totals: { messages: 4 }, media: { other: 1, voiceSeconds: null }, reactions: null } } });
  });

  it('says when the order of day and month is a guess', () => {
    expect(createWorkerCore()({ op: 'parse', app: 'whatsapp', text: '03/04/26, 10:00 - Anna: ciao' })).toMatchObject({ ok: true, ambiguousDates: true });
  });

  it('recognises a phone export loaded into a Telegram chat', () => {
    expect(createWorkerCore()({ op: 'parse', app: 'telegram', text: fx('whatsapp-android.txt') })).toMatchObject({ ok: false, error: 'wrong_app' });
  });

  it('flags the wrong app when the other parser accepts the text', () => {
    expect(createWorkerCore()({ op: 'parse', app: 'whatsapp', text: fx('telegram-group.json') })).toMatchObject({
      ok: false,
      error: 'wrong_app',
    });
  });

  it('reports a plain parse error', () => {
    expect(createWorkerCore()({ op: 'parse', app: 'telegram', text: 'hello' })).toMatchObject({ ok: false, error: 'parse' });
  });

  it('refuses to build before parsing', () => {
    expect(createWorkerCore()(base)).toMatchObject({ ok: false, error: 'no_export' });
  });

  it('reports empty years, empty names and builds with the title', () => {
    const core = createWorkerCore();
    core({ op: 'parse', app: 'whatsapp', text: fx('whatsapp-year.md') });
    expect(core({ ...base, year: 1999 })).toMatchObject({ ok: false, error: 'empty_year' });
    expect(core({ ...base, names: { Chiara: '' } })).toMatchObject({ ok: false, error: 'empty_name' });
    const r = core({ ...base, names: { Tu: 'Marco' }, title: 'Famiglia' });
    expect(r.ok && r.op === 'build' && r.built.stats.title).toBe('Famiglia');
  });
});
