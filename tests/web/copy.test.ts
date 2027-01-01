import { globSync, readFileSync } from 'node:fs';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';
import { ALL_ADMIN } from '../../src/web/admin/copy.ts';
import { ALL_MESSAGES, ALL_TITLE_NAMES } from '../../src/web/lib/copy.ts';
import { ALL_SLIDES_TEXT } from '../../src/web/slides/copy.ts';

// The type check already requires every English entry to exist; these are the ones allowed to equal the Italian.
const SAME_IN_BOTH = new Set(['Chat Rewind · admin', 'Password', 'Passphrase', 'App', 'Link', 'File', 'Emoji', 'GIF']);

function texts(value: unknown, path: string): [path: string, text: string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') return texts((value as (...a: unknown[]) => unknown)(...(path.endsWith('.merge') ? [['A', 'B']] : [2026, 2027])), path);
  return Object.entries(value as object).flatMap(([k, v]) => texts(v, `${path}.${k}`));
}

describe('dictionaries', () => {
  it.each([['admin', ALL_ADMIN], ['messages', ALL_MESSAGES], ['titles', ALL_TITLE_NAMES], ['slides', ALL_SLIDES_TEXT]])('%s: every text is translated', (name, all) => {
    const italian = new Map(texts(all.it, name));
    const same = texts(all.en, name).filter(([path, text]) => /\p{L}/u.test(text) && italian.get(path) === text && !SAME_IN_BOTH.has(text));
    expect(same).toEqual([]);
  });
});

/** Text written straight into a component's markup, which no dictionary could translate. */
function literals(file: string): string[] {
  const found: string[] = [];
  const keep = (data: string): void => { if (/\p{L}/u.test(data)) found.push(data.trim()); };
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node !== 'object' || node === null) return;
    const n = node as Record<string, unknown>;
    if (n.type === 'Text') return keep(n.data as string);
    if (n.type === 'Attribute' && !['label', 'title', 'aria-label', 'placeholder', 'alt'].includes(n.name as string)) {
      // Classes, ids and the like are not shown; snippets and handlers inside them still are visited.
      return [n.value].flat().filter((v) => (v as { type?: string } | null)?.type !== 'Text').forEach(visit);
    }
    Object.values(n).forEach(visit);
  };
  visit(parse(readFileSync(file, 'utf8'), { modern: true }).fragment);
  return found;
}

describe('components', () => {
  it('write no text of their own', () => {
    const files = globSync('src/web/**/*.svelte');
    expect(files.length).toBeGreaterThan(50);
    const found = files.flatMap((f) => literals(f).filter((t) => t !== 'Chat Rewind').map((t) => `${f}: ${t}`));
    expect(found).toEqual([]);
  });
  it('format no date or number in a fixed language', () => {
    const fixed = globSync('src/web/**/*.{svelte,ts}').filter((f) => !f.endsWith('lib/lang.ts') && /it-IT|en-GB/.test(readFileSync(f, 'utf8')));
    expect(fixed).toEqual([]);
  });
});
