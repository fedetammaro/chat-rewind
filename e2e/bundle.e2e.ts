import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { WORDS } from '../src/core/crypto/wordlist.ts';

const WEB = join('dist', 'web');
interface Chunk { file: string; imports?: string[]; dynamicImports?: string[]; css?: string[] }

/** The output files reachable from a manifest entry: its chunk, imports, dynamic imports and css, recursively. */
function reachableFiles(entry: string): string[] {
  const manifest = JSON.parse(readFileSync(join(WEB, '.vite', 'manifest.json'), 'utf8')) as Record<string, Chunk>;
  const files = new Set<string>();
  const seen = new Set<string>();
  const visit = (key: string): void => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`manifest has no entry ${key}`);
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const next of [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])]) visit(next);
  };
  visit(entry);
  return [...files];
}

// The minifier rewrites the array literal (e.g. into a dot-separated string), so match the first words with any short separator.
const needle = new RegExp(WORDS.slice(0, 3).join('\\W{1,3}'));

test('viewer bundle excludes the passphrase word list', () => {
  const files = reachableFiles('viewer/index.html');
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) expect(readFileSync(join(WEB, f), 'utf8'), f).not.toMatch(needle);
});

test('admin bundle carries the word list', () => {
  const files = reachableFiles('admin/index.html');
  expect(files.some((f) => needle.test(readFileSync(join(WEB, f), 'utf8')))).toBe(true);
});
