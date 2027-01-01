import { describe, expect, it } from 'vitest';
import type { ChatExport } from '../../../src/core/model.ts';
import { applyNames, findMerges, namesToSave, prefillNames } from '../../../src/web/admin/names.ts';

const chat: ChatExport = {
  app: 'whatsapp',
  title: 'Marco Uni',
  participants: ['Marco Uni', 'Tu'],
  messages: [
    { ts: 1, sender: 'Marco Uni', text: 'ciao Marco Uni', replyTo: 'Tu', reactions: [{ emoji: '❤️', from: 'Tu' }] },
  ],
};

describe('names', () => {
  it('renames senders, reply targets and reactions but not text', () => {
    const out = applyNames(chat, { 'Marco Uni': 'Marco', Tu: 'Federico' });
    const m = out.messages[0]!;
    expect(m.sender).toBe('Marco');
    expect(m.replyTo).toBe('Federico');
    expect(m.reactions![0]!.from).toBe('Federico');
    expect(m.text).toBe('ciao Marco Uni');
    expect(out.title).toBe('Marco Uni');
    expect(out.participants).toEqual(['Federico', 'Marco']);
  });
  it('merges two people renamed alike', () => {
    const base: ChatExport = { ...chat, participants: ['Giulia', 'Marco', 'Sara'], messages: [] };
    expect(applyNames(base, { Sara: 'Giulia' }).participants).toEqual(['Giulia', 'Marco']);
    expect(findMerges(base.participants, { Sara: 'Giulia' })).toEqual([['Giulia', 'Sara']]);
  });
  it('keeps case-different names apart', () => {
    expect(findMerges(['Giulia', 'Sara'], { Sara: 'giulia' })).toEqual([]);
  });
  it('rejects a blank name', () => {
    expect(() => applyNames({ ...chat, participants: ['Marco'], messages: [] }, { Marco: '  ' })).toThrow(
      new RangeError('empty name: Marco'),
    );
  });
  it('treats prototype property names as plain participants', () => {
    const base: ChatExport = { ...chat, participants: ['constructor', 'toString'], messages: [] };
    expect(applyNames(base, {}).participants).toEqual(['constructor', 'toString']);
    expect(findMerges(base.participants, {})).toEqual([]);
    expect(prefillNames(base.participants, {}, 'Federico')).toEqual({ constructor: 'constructor', toString: 'toString' });
  });
  it('prefills saved, then owner, then original', () => {
    expect(prefillNames(['Tu', 'Chiara', 'Luca'], { Chiara: 'Kiki' }, 'Federico')).toEqual({
      Tu: 'Federico', Chiara: 'Kiki', Luca: 'Luca',
    });
  });
});

describe('namesToSave', () => {
  it('keeps only the renames, merged over the saved ones', () => {
    expect(namesToSave({ Ale: 'Alessandro' }, { 'Marco Uni': 'Marco', Tu: 'Fede', Giulia: 'Giulia' }))
      .toEqual({ Ale: 'Alessandro', 'Marco Uni': 'Marco', Tu: 'Fede' });
  });

  it('drops a saved rename that was set back to the original name', () => {
    expect(namesToSave({ 'Marco Uni': 'Marco' }, { 'Marco Uni': 'Marco Uni' })).toEqual({});
  });

  it('compares after trimming, as the upload does', () => {
    expect(namesToSave({}, { Giulia: ' Giulia ' })).toEqual({});
  });

  it('saves nothing for a big group where nobody is renamed', () => {
    const names = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`Persona ${i}`, `Persona ${i}`]));
    expect(namesToSave({}, names)).toEqual({});
  });
});
