import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { readExport, ZipError } from '../../../src/web/admin/zip.ts';

interface File { name: string; text: string; stored?: boolean; flags?: number; method?: number }

/** A minimal archive; like a phone writing as it goes, it leaves the sizes out of the local headers. */
function zip(files: File[], comment = ''): Blob {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const f of files) {
    const name = Buffer.from(f.name);
    const raw = Buffer.from(f.text);
    const data = f.stored ? raw : deflateRawSync(raw);
    const method = f.method ?? (f.stored ? 0 : 8);
    const extra = Buffer.alloc(7); // only in the local header, so its length must be read from there
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(extra.length, 28);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(f.flags ?? 0x808, 8); entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42);
    locals.push(local, name, extra, data);
    central.push(entry, name);
    at += 30 + name.length + extra.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16); end.writeUInt16LE(Buffer.byteLength(comment), 20);
  return new Blob([Buffer.concat([...locals, dir, end, Buffer.from(comment)])]);
}

const CHAT = '[14/03/26, 09:41:05] Anna: Ciao 🎉';

describe('readExport', () => {
  it('returns a file that is not a zip as it is', async () => {
    expect(await readExport(new Blob([CHAT]))).toBe(CHAT);
    expect(await readExport(new Blob(['']))).toBe('');
  });

  it('finds the chat in an archive made by another tool, next to a photo and a .txt sent in the chat', async () => {
    const text = await readExport(new Blob([readFileSync('tests/fixtures/whatsapp-android.zip')]));
    expect(text).toBe(readFileSync('tests/fixtures/whatsapp-android.txt', 'utf8'));
  });

  it.each<[string, File[]]>([
    ['the only .txt, whatever its name', [{ name: 'chat.txt', text: CHAT }]],
    ['a stored file', [{ name: '_chat.txt', text: CHAT, stored: true }]],
    ['the iPhone chat next to other .txt files', [{ name: '00000003-WhatsApp notes.txt', text: 'x' }, { name: '_chat.txt', text: CHAT }]],
    ['a folder zipped again on a Mac', [{ name: 'Export/', text: '' }, { name: '__MACOSX/Export/._chat.txt', text: 'x' }, { name: 'Export/._chat.txt', text: 'x' }, { name: 'Export/_chat.txt', text: CHAT }]],
  ])('reads %s', async (_, files) => expect(await readExport(zip(files))).toBe(CHAT));

  it('accepts a comment at the end of the archive', async () => {
    expect(await readExport(zip([{ name: '_chat.txt', text: CHAT }], 'made by a phone'))).toBe(CHAT);
  });

  it('never reads the media into memory', async () => {
    const big = zip([{ name: 'VID-1.mp4', text: 'v'.repeat(3_000_000), stored: true }, { name: '_chat.txt', text: CHAT }]);
    const slice = vi.spyOn(big, 'slice');
    const whole = [vi.spyOn(big, 'arrayBuffer'), vi.spyOn(big, 'text'), vi.spyOn(big, 'stream')];
    expect(await readExport(big)).toBe(CHAT);
    for (const spy of whole) expect(spy).not.toHaveBeenCalled();
    expect(slice.mock.results.reduce((sum, r) => sum + (r.value as Blob).size, 0)).toBeLessThan(100_000);
  });

  it.each<[string, () => Blob]>([
    ['no .txt', () => zip([{ name: 'photo.jpg', text: 'x' }])],
    ['an empty archive', () => zip([])],
    ['several .txt files and no telling which', () => zip([{ name: 'a.txt', text: 'x' }, { name: 'b.txt', text: 'y' }])],
    ['a password', () => zip([{ name: '_chat.txt', text: CHAT, flags: 1 }])],
    ['an unknown compression', () => zip([{ name: '_chat.txt', text: CHAT, method: 12 }])],
    ['a truncated file', () => { const z = zip([{ name: '_chat.txt', text: CHAT }]); return z.slice(0, z.size - 30); }],
    ['damaged data', () => zip([{ name: '_chat.txt', text: CHAT, stored: true, method: 8 }])],
  ])('refuses %s', async (_, make) => { await expect(readExport(make())).rejects.toThrow(ZipError); });
});
