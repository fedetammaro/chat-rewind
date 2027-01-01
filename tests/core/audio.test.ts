import { describe, expect, it } from 'vitest';
import { MAX_MUSIC_BYTES, audioType } from '../../src/core/audio';

const bytes = (...parts: (string | number)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'number' ? [p] : [...p].map((c) => c.charCodeAt(0)))));

describe('audioType', () => {
  it('caps music at 10 MB', () => expect(MAX_MUSIC_BYTES).toBe(10_485_760));

  it('detects MP3 by ID3 tag or frame sync', () => {
    expect(audioType(bytes('ID3', 4, 0, 0))).toBe('audio/mpeg');
    expect(audioType(bytes(0xff, 0xfb, 0x90, 0x00))).toBe('audio/mpeg');
  });

  it('detects M4A by the ftyp box', () => {
    expect(audioType(bytes(0, 0, 0, 0x20, 'ftyp', 'M4A '))).toBe('audio/mp4');
  });

  it('rejects other content, truncated input and empty input', () => {
    expect(audioType(bytes('%PDF-1.7'))).toBeUndefined();
    expect(audioType(bytes(0xff, 0xf1, 0x50, 0x80))).toBeUndefined(); // raw AAC
    expect(audioType(bytes(0, 0, 0))).toBeUndefined();
    expect(audioType(bytes())).toBeUndefined();
  });
});
