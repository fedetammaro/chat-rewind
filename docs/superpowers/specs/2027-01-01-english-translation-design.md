# English translation: design

Issue: #1. Approved 2027-01-01.

## Intent

Let people who don't speak Italian host and use Chat Rewind. Whoever installs it picks Italian or English; the admin and the recaps are entirely in that language.

## Goals

- `APP_LANGUAGE=it|en` in `.env`, applied by recreating the container, without a rebuild.
- Missing or empty means `it`. Any other value stops the server at startup with a clear error.
- Every screen in both languages, including dates and numbers.
- Existing installations, recaps, links and passwords keep working unchanged.

## Non-goals

- Time zone setting: stays Europe/Rome. Statistics are computed at upload, so changing it later needs rules of its own. Separate issue.
- WhatsApp exports in other languages: #2.
- Per-chat or per-visitor language.

## Approaches

1. **The server writes the language in `<html lang>`, the client reads it (picked).** One build, no extra request, nothing blocked by the CSP, correct `lang` from the first byte.
2. One build per language: changing language needs a rebuild.
3. An API call for the setting: delays the first screen and adds a failure mode.

## Design

- **Text:** typed dictionaries, including the text now inside the Svelte files. Italian defines the shape; a missing English entry fails the type check.
- **English formats:** British style with a 24-hour clock ("5 Mar, 18:30", "1,234").
- **Stopwords:** independent of the interface language. Italian and English stay merged for every chat, plus a few missing English fillers ("yeah", "gonna").
- **Passwords:** the English interface generates them from the EFF large word list (CC BY 3.0 US, credited), filtered like the Italian one. Four words give about 51.6 bits, above the 50-bit minimum enforced by the code (Italian: 52.0). The list only affects generation, never unlocking.
- **Tests:** both languages, the default, the invalid value.
- **Docs:** README and `docs/deploy.md` explain the setting.

## Left to the builder

Dictionary layout, English wording, test structure.
