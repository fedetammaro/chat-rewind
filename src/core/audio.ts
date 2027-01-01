export const MAX_MUSIC_BYTES = 10 * 1024 * 1024;

/** Reads the content, never the file name. */
export function audioType(bytes: Uint8Array): 'audio/mpeg' | 'audio/mp4' | undefined {
  const at = (from: number, tag: string) => [...tag].every((c, i) => bytes[from + i] === c.charCodeAt(0));
  const [b0, b1 = 0] = bytes;
  // MPEG frame sync with layer III bits; the layer check keeps raw AAC out.
  if (at(0, 'ID3') || (b0 === 0xff && (b1 & 0xe0) === 0xe0 && (b1 & 0x06) === 0x02)) return 'audio/mpeg';
  return at(4, 'ftyp') ? 'audio/mp4' : undefined;
}
