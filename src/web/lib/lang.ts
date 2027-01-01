import { isLang } from '../../core/lang.ts';
import type { Lang } from '../../core/lang.ts';

// The server writes the language chosen by the host in <html lang>; outside a page (tests) it is the default.
const marked = typeof document === 'undefined' ? undefined : document.documentElement.lang;
export const lang: Lang = isLang(marked) ? marked : 'it';

/** Picks the entry for the chosen language. */
export const byLang = <T>(all: Record<Lang, T>): T => all[lang];

// British English: day before month, like the 24-hour clock used everywhere.
export const LOCALE = byLang({ it: 'it-IT', en: 'en-GB' });
