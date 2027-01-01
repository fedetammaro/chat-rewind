import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** The image runs the sources as they are, so every file reached by a runtime import must be copied into it. */
const ENTRIES = ['src/server/main.ts', 'scripts/hash-admin-password.ts'];

function reached(): string[] {
  const seen = new Set(ENTRIES);
  for (const file of seen) { // a Set also visits what is added while iterating
    // Transpiling drops the type-only imports, as Node's type stripping does.
    const js = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText;
    for (const { fileName } of ts.preProcessFile(js, true, true).importedFiles) {
      if (fileName.startsWith('.')) seen.add(join(dirname(file), fileName));
    }
  }
  return [...seen];
}

/** What the last stage copies from the repository (`COPY --from` takes from another stage). */
function copied(): string[] {
  const runtime = readFileSync('Dockerfile', 'utf8').split(/^FROM /m).at(-1)!;
  return [...runtime.matchAll(/^COPY (?!--)(.+)$/gm)].flatMap((m) => m[1]!.trim().split(/\s+/).slice(0, -1)).map((s) => join(s));
}

describe('Dockerfile', () => {
  it('copies every file the server and the hash script import at runtime', () => {
    const sources = copied();
    const files = reached();
    expect(files).toContain('src/server/admin.ts');
    expect(files.filter((f) => !sources.some((s) => f === s || f.startsWith(`${s}/`)))).toEqual([]);
  });
});
