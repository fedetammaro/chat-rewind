export type App = 'telegram' | 'whatsapp';
export type ChatKind = 'private' | 'group';
export type MediaKind = 'photo' | 'video' | 'voice' | 'sticker' | 'gif' | 'file' | 'other';
export interface Reaction { emoji: string; from: string }
export interface Message {
  ts: number; // epoch ms
  sender: string;
  text: string; // the sender's own text only; '' if none
  media?: MediaKind;
  voiceSeconds?: number; // Telegram voice notes only
  stickerEmoji?: string;
  replyTo?: string; // display name of the replied-to sender, when resolvable
  reactions?: Reaction[];
}
// messages sorted by ts; participants sorted by localeCompare('it')
// ambiguousDates: the file never shows whether its dates start with the day or the month, and the day was assumed
export interface ChatExport { app: App; title: string; participants: string[]; messages: Message[]; ambiguousDates?: true }
export class ParseError extends Error {
  override name = 'ParseError';
}
