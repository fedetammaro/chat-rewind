import type { TitleId } from '../../core/stats/types.ts';

export const TITLE_NAMES: Record<TitleId, string> = {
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

export const MESSAGES = {
  invalid: 'Password sbagliata o link non valido.',
  rate_limited: 'Troppi tentativi. Riprova tra un quarto d\'ora.',
  network: 'Il server non risponde, riprova tra poco.',
  expired: 'Sessione scaduta, reinserisci la password',
  broken: 'Qualcosa è andato storto con questo anno.',
  unexpected: 'Qualcosa è andato storto. Riprova tra poco.',
  empty: 'Non c\'è ancora niente da vedere. Torna a gennaio! 🎉',
  tapToContinue: 'tocca per continuare →',
  replay: '↻ Rivedi la storia',
  opening: 'Sto aprendo…',
  retry: 'Riprova',
  back: 'Indietro',
  backToRecap: 'Torna al riepilogo',
  muteMusic: 'Disattiva la musica',
  unmuteMusic: 'Attiva la musica',
} as const;
