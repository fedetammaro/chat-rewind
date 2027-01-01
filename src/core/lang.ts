export const LANGUAGES = ['it', 'en'] as const;
export type Lang = (typeof LANGUAGES)[number];

export const isLang = (v: unknown): v is Lang => LANGUAGES.some((l) => l === v);
