/** The archive has no chat we can read: opening it and loading the file inside still works. */
export class ZipError extends Error {
  override name = 'ZipError';
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END_BYTES = 22;
const MAX_COMMENT = 0xffff;

interface Entry { name: string; encrypted: boolean; method: number; packed: number; size: number; offset: number }

const view = async (b: Blob): Promise<DataView> => new DataView(await b.arrayBuffer());

/** The archive's index, which sits at its end. Archives over 4 GB (ZIP64) fail the checks here. */
async function entries(file: Blob): Promise<Entry[]> {
  const tail = await view(file.slice(Math.max(0, file.size - END_BYTES - MAX_COMMENT)));
  let end = tail.byteLength - END_BYTES;
  while (end >= 0 && !(tail.getUint32(end, true) === END && end + END_BYTES + tail.getUint16(end + 20, true) === tail.byteLength)) end--;
  if (end < 0) throw new ZipError('no end record');
  const length = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const index = await view(file.slice(start, start + length));
  const out: Entry[] = [];
  for (let at = 0, left = tail.getUint16(end + 10, true); left > 0; left--) {
    if (index.getUint32(at, true) !== CENTRAL) throw new ZipError('damaged index');
    const nameLength = index.getUint16(at + 28, true);
    out.push({
      name: new TextDecoder().decode(new Uint8Array(index.buffer, at + 46, nameLength)),
      encrypted: (index.getUint16(at + 8, true) & 1) === 1,
      method: index.getUint16(at + 10, true),
      packed: index.getUint32(at + 20, true),
      size: index.getUint32(at + 24, true),
      offset: index.getUint32(at + 42, true),
    });
    at += 46 + nameLength + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
  }
  return out;
}

/** With media, the archive may also hold .txt files sent in the chat. */
function findChat(all: Entry[]): Entry {
  const base = (e: Entry): string => e.name.split('/').at(-1)!;
  const texts = all.filter((e) => /\.txt$/i.test(e.name) && !e.name.startsWith('__MACOSX/') && !base(e).startsWith('._'));
  const choices = [texts.filter((e) => base(e) === '_chat.txt'), texts.filter((e) => /whatsapp/i.test(base(e))), texts]; // iPhone, Android, renamed
  const chat = choices.find((c) => c.length > 0);
  if (chat?.length !== 1) throw new ZipError('no single chat file');
  return chat[0]!;
}

async function extract(file: Blob, e: Entry): Promise<string> {
  if (e.encrypted || (e.method !== 0 && e.method !== 8)) throw new ZipError('unsupported entry');
  const head = await view(file.slice(e.offset, e.offset + 30));
  if (head.getUint32(0, true) !== LOCAL) throw new ZipError('damaged entry');
  const start = e.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const packed = file.slice(start, start + e.packed);
  const bytes = await (e.method === 0 ? packed : new Response(packed.stream().pipeThrough(new DecompressionStream('deflate-raw')))).arrayBuffer();
  if (bytes.byteLength !== e.size) throw new ZipError('wrong size');
  return new TextDecoder().decode(bytes);
}

/** The text of an export; from a WhatsApp .zip only the chat is read, so large media never fill the memory. */
export async function readExport(file: Blob): Promise<string> {
  const start = await view(file.slice(0, 4));
  const isZip = start.byteLength === 4 && [LOCAL, END].includes(start.getUint32(0, true));
  if (!isZip) return file.text();
  try {
    return await extract(file, findChat(await entries(file)));
  } catch (cause) {
    throw cause instanceof ZipError ? cause : new ZipError('damaged archive', { cause });
  }
}
