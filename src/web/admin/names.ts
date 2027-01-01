import type { ChatExport } from '../../core/model.ts';

/** Maps an export name to its display name. */
export type Names = Record<string, string>;

const clean = (name: string, original: string): string => {
  const v = name.trim().normalize('NFC');
  if (v === '') throw new RangeError(`empty name: ${original}`);
  return v;
};

export function applyNames(chat: ChatExport, names: Names): ChatExport {
  const map = (n: string): string => (Object.hasOwn(names, n) ? clean(names[n]!, n) : n);
  return {
    ...chat,
    participants: [...new Set(chat.participants.map(map))].sort((a, b) => a.localeCompare(b, 'it')),
    messages: chat.messages.map((m) => ({
      ...m,
      sender: map(m.sender),
      ...(m.replyTo !== undefined && { replyTo: map(m.replyTo) }),
      ...(m.reactions && { reactions: m.reactions.map((r) => ({ ...r, from: map(r.from) })) }),
    })),
  };
}

/** Groups of originals that end up with the same display name. */
export function findMerges(participants: string[], names: Names): string[][] {
  const byName = new Map<string, string[]>();
  for (const p of participants) {
    const d = (Object.hasOwn(names, p) ? names[p]! : p).trim().normalize('NFC');
    byName.set(d, [...(byName.get(d) ?? []), p]);
  }
  return [...byName.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort())
    .sort((a, b) => a[0]!.localeCompare(b[0]!));
}

export function prefillNames(participants: string[], saved: Names, ownerName: string | undefined): Names {
  return Object.fromEntries(
    participants.map((p) => [p, Object.hasOwn(saved, p) ? saved[p]! : p === 'Tu' && ownerName ? ownerName : p]),
  );
}

/** The names to keep in the chat meta: saved renames updated with the current ones, minus any name left as the original. */
export function namesToSave(saved: Names, current: Names): Names {
  return Object.fromEntries(Object.entries({ ...saved, ...current }).filter(([p, v]) => v.trim().normalize('NFC') !== p));
}
