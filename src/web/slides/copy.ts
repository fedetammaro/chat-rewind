import type { App } from '../../core/model.ts';
import type { YearStats } from '../../core/stats/types.ts';
import { byLang } from '../lib/lang.ts';

/** The text before and after a highlighted value. */
type Around = [before: string, after: string];
type MediaRow = Exclude<keyof YearStats['media'], 'voiceSeconds'>;

const APP_NAME: Record<App, string> = { whatsapp: 'WhatsApp', telegram: 'Telegram' };

interface SlidesText {
  intro: (year: number, app: App) => string;
  totals: (people: string, year: number) => Around;
  perDay: (n: string) => string;
  firstOfYear: (year: number) => string;
  hours: Around;
  weekdays: Around;
  heatmap: string;
  heatmapUnit: string;
  streak: Around;
  streakDates: (start: string, end: string) => string;
  busiestDay: Around;
  /** `messages` is a count with its noun, from `fmtMessages`. */
  busiestDayOpening: (messages: string) => string;
  emoji: Around;
  words: Around;
  starters: (name: string) => Around;
  replySpeed: (name: string) => Around;
  replies: (name: string) => Around;
  nightOwl: Around;
  nightOwlLatest: string;
  months: string;
  media: string;
  mediaRows: Record<MediaRow, string>;
  voiceTime: Around;
  reactions: Around;
  leaderboard: string;
  yearOverYear: string;
  outro: (year: number) => string;
  tiles: Record<
    'totals' | 'firstOfYear' | 'hours' | 'weekdays' | 'heatmap' | 'streak' | 'busiestDay' | 'emoji' | 'words' | 'starters'
    | 'replySpeed' | 'replies' | 'nightOwl' | 'months' | 'media' | 'reactions' | 'leaderboard' | 'yearOverYear', string>;
}

const IT: SlidesText = {
  intro: (year, app) => `Il vostro ${year} su ${APP_NAME[app]}`,
  totals: (people, year) => [`${people}, nel ${year} vi siete scritti `, ' messaggi'],
  perDay: (n) => `In media ${n} al giorno`,
  firstOfYear: (year) => `Il ${year} è iniziato così`,
  hours: ['Di solito scrivete verso le ', ''],
  weekdays: ['Il giorno preferito per scrivervi è il ', ''],
  heatmap: 'Il vostro anno, giorno per giorno',
  heatmapUnit: 'messaggi al giorno',
  streak: ['Vi siete scritti ', ' giorni di fila'],
  streakDates: (start, end) => `Dal ${start} al ${end}`,
  busiestDay: ['Il giorno più intenso è stato il ', ''],
  busiestDayOpening: (messages) => `${messages}. Si è aperto con:`,
  emoji: ['Le vostre emoji preferite: ', ''],
  words: ['Le parole che usate di più: ', ''],
  starters: (name) => [`${name} ha iniziato il `, ' delle conversazioni'],
  replySpeed: (name) => [`${name} risponde più in fretta: `, ''],
  replies: (name) => [`${name} riceve più risposte: `, ''],
  nightOwl: ['Il ', ' dei vostri messaggi arriva di notte'],
  nightOwlLatest: 'Il più tardivo:',
  months: 'Il primo messaggio di ogni mese',
  media: 'Foto, vocali e tutto il resto',
  mediaRows: { photo: 'Foto', video: 'Video', voice: 'Vocali', sticker: 'Sticker', gif: 'GIF', file: 'File', other: 'Altro', links: 'Link' },
  voiceTime: ['In vocali avete parlato per ', ''],
  reactions: ['Le reazioni più usate: ', ''],
  leaderboard: 'La classifica del gruppo',
  yearOverYear: 'Rispetto all\'anno scorso',
  outro: (year) => `Questo è stato il vostro ${year}.`,
  tiles: {
    totals: 'Messaggi',
    firstOfYear: 'Il primo messaggio',
    hours: 'Ora di punta',
    weekdays: 'Giorno preferito',
    heatmap: 'Giorni attivi',
    streak: 'Giorni di fila',
    busiestDay: 'Giorno più intenso',
    emoji: 'Emoji',
    words: 'Parola più usata',
    starters: 'Inizia più spesso',
    replySpeed: 'Risponde più in fretta',
    replies: 'Più risposte ricevute',
    nightOwl: 'Messaggi di notte',
    months: 'Mesi con messaggi',
    media: 'Foto, video e altro',
    reactions: 'Reazione preferita',
    leaderboard: 'Membri',
    yearOverYear: 'Anno su anno',
  },
};

const EN: SlidesText = {
  intro: (year, app) => `Your ${year} on ${APP_NAME[app]}`,
  totals: (people, year) => [`${people}, in ${year} you exchanged `, ' messages'],
  perDay: (n) => `${n} a day on average`,
  firstOfYear: (year) => `This is how ${year} began`,
  hours: ['You usually write at around ', ''],
  weekdays: ['Your favourite day to chat is ', ''],
  heatmap: 'Your year, day by day',
  heatmapUnit: 'messages per day',
  streak: ['You wrote to each other ', ' days in a row'],
  streakDates: (start, end) => `From ${start} to ${end}`,
  busiestDay: ['Your busiest day was ', ''],
  busiestDayOpening: (messages) => `${messages}. It opened with:`,
  emoji: ['Your favourite emoji: ', ''],
  words: ['The words you use most: ', ''],
  starters: (name) => [`${name} started `, ' of the conversations'],
  replySpeed: (name) => [`${name} replies the fastest: `, ''],
  replies: (name) => [`${name} gets the most replies: `, ''],
  nightOwl: ['', ' of your messages are sent at night'],
  nightOwlLatest: 'The latest one:',
  months: 'The first message of each month',
  media: 'Photos, voice messages and everything else',
  mediaRows: { photo: 'Photos', video: 'Videos', voice: 'Voice messages', sticker: 'Stickers', gif: 'GIFs', file: 'Files', other: 'Other', links: 'Links' },
  voiceTime: ['In voice messages you talked for ', ''],
  reactions: ['Your most used reactions: ', ''],
  leaderboard: 'The group leaderboard',
  yearOverYear: 'Compared with last year',
  outro: (year) => `That was your ${year}.`,
  tiles: {
    totals: 'Messages',
    firstOfYear: 'The first message',
    hours: 'Peak hour',
    weekdays: 'Favourite day',
    heatmap: 'Active days',
    streak: 'Days in a row',
    busiestDay: 'Busiest day',
    emoji: 'Emoji',
    words: 'Most used word',
    starters: 'Starts most often',
    replySpeed: 'Replies the fastest',
    replies: 'Most replies received',
    nightOwl: 'Messages at night',
    months: 'Months with messages',
    media: 'Photos, videos and more',
    reactions: 'Favourite reaction',
    leaderboard: 'Members',
    yearOverYear: 'Year over year',
  },
};

export const ALL_SLIDES_TEXT = { it: IT, en: EN };
export const SLIDES_TEXT = byLang(ALL_SLIDES_TEXT);
