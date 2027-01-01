import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blobAad, createDataKey, decryptJson, encryptJson } from '../../src/core/crypto/envelope';
import { parseTelegram } from '../../src/core/parse/telegram';
import { parseWhatsApp } from '../../src/core/parse/whatsapp';
import { compareYears, computeYearStats } from '../../src/core/stats';

const read = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

// Golden files change only when a stat's definition changes on purpose, in a commit explaining why.
describe('golden pipeline', () => {
  it.each([
    ['telegram-group', () => parseTelegram(read('telegram-group.json')), 'group'],
    ['whatsapp-year', () => parseWhatsApp(read('whatsapp-year.md'), 'Owner'), 'private'],
  ] as const)('%s 2026 stats match the golden file', async (name, parse, kind) => {
    const stats = computeYearStats(parse(), 2026, kind);
    await expect(JSON.stringify(stats, null, 2)).toMatchFileSnapshot(`./__golden__/${name}-2026.json`);
  });
  it('stats survive encrypt → decrypt unchanged', async () => {
    const stats = computeYearStats(parseTelegram(read('telegram-group.json')), 2026, 'group');
    const dk = await createDataKey();
    expect(await decryptJson(dk, await encryptJson(dk, stats, blobAad('s', 2026)), blobAad('s', 2026))).toEqual(stats);
  });
  it('2026 vs 2025 comparison is stable', () => {
    const c = parseTelegram(read('telegram-group.json'));
    expect(compareYears(computeYearStats(c, 2026, 'group'), computeYearStats(c, 2025, 'group'))).toMatchSnapshot();
  });
});
