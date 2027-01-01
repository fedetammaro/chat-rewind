# WhatsApp `.txt` import: design and plan

Issue: #2, first item. Agreed 2027-01-01.

## Intent

Accept the `.txt` that WhatsApp exports from the phone, which is what most people have, next to the WhatsApp Web `.md`.

## Sources

- WhatsApp publishes no specification. The formats come from <https://github.com/Amberword/whatsapp-export-format> (checked December 2026).
- The Android Italian format was checked against a real export, which is not in the repository. It confirmed messages, `<Media omessi>`, deleted messages and system lines. iPhone, English, edited messages and attachment names come from the documentation only.

## Approaches

1. **Our own parser (picked).** Strict errors, media kinds and the same output as the other parsers.
2. The `whatsapp-chat-parser` library: does not recognise media placeholders and does not report ambiguous dates.

## Design

- **Same file field.** The content decides: a leading `# ` is the `.md`, anything else is tried as `.txt`.
- **Layouts:** Android `14/03/26, 09:41 - Anna: text` and iPhone `[14/03/26, 09:41:05] Anna: text`, 12 or 24 hours. The first line picks the layout for the whole file, and must be a message header or the file is refused.
- **Date order:** year first if it has four digits; else a number above 12 decides; else the order that keeps messages chronological; else day first, with a note to the admin.
- **Phrases:** Italian and English, whatever the interface language.
- **Dropped:** system lines and deleted messages. On iPhone, system text starts with U+200E. On Android it has no sender; a group name containing `: ` would look like one, so an unclosed quote before the colon marks a system line.
- **Media:** `<Media omessi>` counts as "other". Exports with media name each file, which tells photos, voice messages and stickers apart.
- **Times** are read as Europe/Rome, like the `.md`.

## Out of scope

Opening `.zip` files, other languages, reactions. Replies are not in the file, so the slide about them stays hidden.

## Tasks

- [x] `src/core/parse/whatsapp-txt.ts`: `parseWhatsAppTxt(txt: string): ChatExport`, with `ambiguousDates?: true` in `ChatExport`; tests in `tests/core/parse/whatsapp-txt.test.ts`
- [x] Worker and admin: pick the parser by content, show the note; tests in `tests/web/admin/worker-core.test.ts` and `e2e/admin-years.e2e.ts`
- [x] README: how to get the file on Android and iPhone
