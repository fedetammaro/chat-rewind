# English translation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The host picks Italian or English with one `.env` variable, and the admin and recaps are entirely in that language.

**Architecture:** The server validates `APP_LANGUAGE` and writes it in the `<html lang>` of both pages. The client reads it once at load (`src/web/lib/lang.ts`) and picks its dictionaries and formatters from it.

**Tech Stack:** Node 24, Hono, Svelte 5, Vitest, Playwright. No new dependency.

**Spec:** `docs/superpowers/specs/2027-01-01-english-translation-design.md`

## Global Constraints

- `APP_LANGUAGE`: `it` or `en`; missing or empty means `it`; anything else stops the server. Errors name the variable, never its value.
- Italian text, statistics and passwords stay exactly as they are: every existing test passes unchanged, apart from `readConfig`'s defaults.
- English dates are British with a 24-hour clock: `14 Mar`, `1 Jan, 00:03`, `18,432`.
- Passwords: at least 4 words and 50 bits. The EFF list is CC BY 3.0 US and must be credited.
- The time zone stays Europe/Rome. No inline script (CSP).

## Review Focus

1. A recap created in Italian and opened after switching to English: opens, all in English. (Task 5)
2. `APP_LANGUAGE=` left empty in `.env`: Italian, no crash. (Task 1)
3. `APP_LANGUAGE=EN` or `english`: clear error at startup. (Task 1)
4. A count of 1 in English: "1 message", not "1 messages". (Task 3)
5. Text added later directly in a Svelte file: a test fails. (Task 4)

---

### Task 1: The setting, from `.env` to the page

**Files:** create `src/core/lang.ts`; modify `src/server/config.ts`, `main.ts`, `app.ts`; test `tests/server/{config,app,smoke}.test.ts`, `tests/server/helpers.ts`

**Interfaces:** produces `LANGUAGES`, `type Lang = 'it' | 'en'`, `isLang(v: unknown): v is Lang`; `Config.lang`, `Deps.lang: Lang`.

- [ ] Failing tests: default and `''` give `it`; `en` gives `en`; `EN`, `english`, `fr` throw `/APP_LANGUAGE/`; both pages (from the real source HTML) contain `<html lang="en">` when `lang: 'en'`; `main.ts` exits non-zero naming `APP_LANGUAGE`
- [ ] Implement: the page routes read the HTML and replace the `lang` value of `<html>`; a missing file stays a 404
- [ ] `npx vitest run tests/server tests/deploy/dockerfile.test.ts` passes; commit

### Task 2: English passwords and stopwords

**Files:** create `src/core/crypto/wordlist-en.ts`; modify `src/core/crypto/passphrase.ts`, `src/core/stats/stopwords.ts`; test `tests/core/crypto/passphrase.test.ts`, `tests/core/stats/text.test.ts`, `e2e/bundle.e2e.ts`

**Interfaces:** produces `generatePassphrase(lang: Lang = 'it'): string`, `passphraseWords(lang: Lang): number`.

- [ ] Failing tests, for each list: unique, `/^[a-z]{4,9}$/`, no offensive words, at least 50 bits with the smallest word count of 4 or more; English passwords use English words only; "yeah gonna wanna" gives no top words
- [ ] Implement; the list header gives source, license and changes, as in `wordlist.ts`
- [ ] The viewer bundle contains neither list; commit

### Task 3: Viewer, slides and formats

**Files:** create `src/web/lib/lang.ts`, `src/web/slides/copy.ts`; modify `src/web/lib/{copy,format}.ts`, `src/web/slides/*.svelte`, `src/web/viewer/*.svelte`; test `tests/web/{format,copy}.test.ts`

**Interfaces:** produces `lang: Lang` (from `document.documentElement.lang`, else `it`), `LOCALE: 'it-IT' | 'en-GB'`, `byLang<T>(all: Record<Lang, T>): T`; `SLIDES_TEXT`, whose headings with a highlighted value are `[before, after]` pairs.

- [ ] Failing tests: English formats (Global Constraints), "A, B and C", "1 message in 2025", media labels
- [ ] Implement with the English dictionary typed as the Italian one; commit

### Task 4: Admin

**Files:** modify `src/web/admin/copy.ts`, `src/web/admin/*.svelte`; test `tests/web/copy.test.ts`

- [ ] Failing test: parse every `.svelte` file with `svelte/compiler`; no literal text or `aria-label` other than names and words equal in both languages
- [ ] Implement; `npm run typecheck && npm run lint` passes; commit

### Task 5: Browser tests in English

**Files:** modify `e2e/global-setup.ts`, `e2e/fixtures.ts`; create `e2e/english.e2e.ts`, `e2e/admin-english.e2e.ts`

**Interfaces:** `State.englishURL`: a second server with `APP_LANGUAGE=en` on a copy of the database seeded in Italian.

- [ ] Every slide and the recap show no Italian dictionary text; wrong password and admin flow (login, new chat, add year, chat page) in English
- [ ] Full browser suite passes; commit

### Task 6: Documentation

**Files:** modify `README.md`, `docs/deploy.md`

- [ ] How to choose and change the language (`docker compose up -d`, since `restart` doesn't reread `.env`), English labels, fun titles in both languages, EFF credit; commit
