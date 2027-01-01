import type { ChatExport, ChatKind } from '../../core/model.ts';
import { compareYears, computeYearStats, guessFullYear } from '../../core/stats/index.ts';
import type { YearStats } from '../../core/stats/types.ts';
import { romeParts } from '../../core/time.ts';
import { applyNames } from './names.ts';
import type { Names } from './names.ts';

export interface BuiltYear { year: number; stats: YearStats; firstDate: string; lastDate: string; fullYear: boolean }

export function yearsIn(chat: ChatExport): number[] {
  return [...new Set(chat.messages.map((m) => romeParts(m.ts).year))].sort((a, b) => b - a);
}

export function defaultYear(years: number[], currentYear: number): number {
  if (years.length === 0) throw new RangeError('no years');
  return years.find((y) => y < currentYear) ?? years[0]!;
}

export function coverage(chat: ChatExport, year: number): { first: string; last: string; guess: boolean } {
  const dates = chat.messages.map((m) => romeParts(m.ts)).filter((p) => p.year === year).map((p) => p.date).sort();
  if (dates.length === 0) throw new RangeError(`no messages in ${year}`);
  return { first: dates[0]!, last: dates[dates.length - 1]!, guess: guessFullYear(chat, year) };
}

export function buildYear(
  chat: ChatExport,
  o: { year: number; kind: ChatKind; fullYear: boolean; names: Names; title: string; previous?: YearStats },
): BuiltYear {
  const renamed = applyNames(chat, o.names);
  const stats = computeYearStats(renamed, o.year, o.kind, { fullYear: o.fullYear });
  stats.title = o.title;
  if (o.previous?.year === o.year - 1) stats.previousYear = compareYears(stats, o.previous);
  const { first, last } = coverage(renamed, o.year);
  return { year: o.year, stats, firstDate: first, lastDate: last, fullYear: o.fullYear };
}
