import type { MediaKind } from '../../core/model.ts';
import type { TitleId } from '../../core/stats/types.ts';
import { byLang } from './lang.ts';

const TITLE_NAMES_IT: Record<TitleId, string> = {
  chatterbox: 'Il chiacchierone',
  ghost: 'Il fantasma',
  novelist: 'Il romanziere',
  'night-owl': 'Il nottambulo',
  starter: 'Il rompighiaccio',
  speedster: 'Il fulmine',
  photographer: 'Il fotografo',
  'voice-actor': 'Il doppiatore',
  'sticker-lord': 'Il re degli sticker',
  'early-bird': 'Il mattiniero',
};

const TITLE_NAMES_EN: typeof TITLE_NAMES_IT = {
  chatterbox: 'The chatterbox',
  ghost: 'The ghost',
  novelist: 'The novelist',
  'night-owl': 'The night owl',
  starter: 'The icebreaker',
  speedster: 'The speedster',
  photographer: 'The photographer',
  'voice-actor': 'The voice actor',
  'sticker-lord': 'The sticker champion',
  'early-bird': 'The early bird',
};

const MESSAGES_IT = {
  invalid: 'Password sbagliata o link non valido.',
  rate_limited: 'Troppi tentativi. Riprova tra un quarto d\'ora.',
  network: 'Il server non risponde, riprova tra poco.',
  expired: 'Sessione scaduta, reinserisci la password',
  broken: 'Qualcosa è andato storto con questo anno.',
  unexpected: 'Qualcosa è andato storto. Riprova tra poco.',
  empty: 'Non c\'è ancora niente da vedere. Torna a gennaio! 🎉',
  tapToContinue: 'tocca per continuare →',
  replay: '↻ Rivedi la storia',
  password: 'Password',
  open: 'Apri',
  opening: 'Sto aprendo…',
  retry: 'Riprova',
  back: 'Indietro',
  next: 'Avanti',
  backToRecap: 'Torna al riepilogo',
  recapTitle: (year: number) => `Il vostro ${year} ✨`,
  year: 'Anno',
  muteMusic: 'Disattiva la musica',
  unmuteMusic: 'Attiva la musica',
};

const MESSAGES_EN: typeof MESSAGES_IT = {
  invalid: 'Wrong password or invalid link.',
  rate_limited: 'Too many attempts. Try again in 15 minutes.',
  network: 'The server is not responding, try again shortly.',
  expired: 'Session expired, enter the password again',
  broken: 'Something went wrong with this year.',
  unexpected: 'Something went wrong. Try again shortly.',
  empty: 'There is nothing to see yet. Come back in January! 🎉',
  tapToContinue: 'tap to continue →',
  replay: '↻ Watch the story again',
  password: 'Password',
  open: 'Open',
  opening: 'Opening…',
  retry: 'Try again',
  back: 'Back',
  next: 'Next',
  backToRecap: 'Back to the recap',
  recapTitle: (year) => `Your ${year} ✨`,
  year: 'Year',
  muteMusic: 'Mute the music',
  unmuteMusic: 'Unmute the music',
};

const MEDIA_IT: Record<MediaKind, string> = {
  photo: '📷 Foto', video: '🎬 Video', voice: '🎤 Vocale', sticker: 'Sticker', gif: 'GIF', file: '📎 File', other: 'Allegato',
};

/** The words used by format.ts; numbers and dates arrive already formatted. */
const FORMAT_IT = {
  and: 'e',
  quoted: (text: string) => `«${text}»`,
  messages: (n: string) => `${n} messaggi`,
  coverage: (first: string, last: string) => `Dati dal ${first} al ${last}`,
  inYear: (what: string, year: number) => `${what} nel ${year}`,
  comparedWith: (delta: string, year: number) => `${delta} rispetto al ${year}`,
  media: MEDIA_IT,
};

const FORMAT_EN: typeof FORMAT_IT = {
  and: 'and',
  quoted: (text) => `“${text}”`,
  messages: (n) => `${n} ${n === '1' ? 'message' : 'messages'}`,
  coverage: (first, last) => `Data from ${first} to ${last}`,
  inYear: (what, year) => `${what} in ${year}`,
  comparedWith: (delta, year) => `${delta} compared with ${year}`,
  media: {
    photo: '📷 Photo', video: '🎬 Video', voice: '🎤 Voice message', sticker: 'Sticker', gif: 'GIF', file: '📎 File', other: 'Attachment',
  },
};

export const ALL_TITLE_NAMES = { it: TITLE_NAMES_IT, en: TITLE_NAMES_EN };
export const ALL_MESSAGES = { it: MESSAGES_IT, en: MESSAGES_EN };

export const TITLE_NAMES = byLang(ALL_TITLE_NAMES);
export const MESSAGES = byLang(ALL_MESSAGES);
export const FORMAT = byLang({ it: FORMAT_IT, en: FORMAT_EN });
