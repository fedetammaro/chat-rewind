# Chat Rewind

A self-hosted, Wrapped-style yearly recap for your Telegram and WhatsApp chats. You host it, load a chat export, and send your friends a link and a password. They open a story of your year together: totals, busiest days, favourite emoji and words, reply times, and fun titles for groups.

<p>
  <img src="docs/screenshots/viewer/tgGroup-2026-01-intro.png" width="200" alt="Opening slide of a group recap">
  <img src="docs/screenshots/viewer/tgGroup-2026-06-heatmap.png" width="200" alt="Heatmap of messages per day">
  <img src="docs/screenshots/viewer/tgGroup-2026-17-leaderboard.png" width="200" alt="Leaderboard with the fun titles">
</p>

More in [docs/screenshots](docs/screenshots). The chats shown are made up.

**Good to know before you start**

- The interface is in **Italian or English**: you choose when you install it, and it applies to the admin and to every recap. Italian is the default, and the one in the screenshots.
- Times and days always use the Europe/Rome time zone.
- There is one admin (you). Friends only need the link and the password, no account.

## Your chats stay yours

- **No third-party service receives your export.** There is no analytics, tracking or external API. The file is read and analysed inside the admin's browser, and it is never uploaded, not even to your own Chat Rewind server.
- **Your messages are not stored in full.** Only the recap is kept: counts, names, top words and emoji, plus a few quoted messages (the first of the year, of each month and of the busiest day, and the latest one at night), and any closing message or music you add.
- **Nothing in the recap is stored in plain text.** The browser encrypts it with AES-256-GCM before uploading, so the server only holds data it cannot read.
- **Only your passphrase or the chat's password opens it.** Each chat has its own random key, locked once with your admin passphrase and once with that chat's password. Neither ever reaches the server in readable form. If you lose the passphrase, nobody can recover your admin access to the chats.

What the server can see, because it needs it to work: the random link IDs, which years exist with their first and last message dates, whether a year covers the full 12 months and has music, when chats were created or revoked, and when a recap was opened.

Two limits to keep in mind. If you publish the app through an external service, such as a tunnel, the traffic passes through it; the recaps and music in it are already encrypted. And as with any web app, whoever controls the server controls the code your browser runs, so only open recaps hosted by someone you trust.

## Quick start

You need a computer or server with [Docker](https://docs.docker.com/engine/install/) and Git. To try the app on your own machine:

```sh
git clone https://github.com/fedetammaro/chat-rewind.git
cd chat-rewind
docker compose build

# Choose the admin password: type it (it stays hidden) and press Enter
read -rs PW && printf "ADMIN_PASSWORD_HASH='%s'\n" "$(printf '%s' "$PW" | docker run --rm -i chat-rewind node scripts/hash-admin-password.ts)" > .env; unset PW

# Choose the language: en (English) or it (Italian, the default)
echo 'APP_LANGUAGE=en' >> .env

mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

Open <http://localhost:3000/admin>. To share recaps with friends the app needs a public HTTPS address: how you provide it is up to you. **[docs/deploy.md](docs/deploy.md)** explains the installation step by step, what a public setup needs, updates and backups.

## Create your first recap

The Italian labels are in brackets.

1. **Log in** with the admin password, then choose a **passphrase** and type it twice. Write it down somewhere safe: it cannot be recovered.
2. **Create the chat** with `+ New` (`+ Nuova`): title, app, and `One-to-one` (`Privata`) or `Group` (`Gruppo`). Keep the generated password, then press `Create` (`Crea`).
3. **Add a year** with `+ Add year` (`+ Aggiungi anno`): choose the export file, pick the year, check the names, look at the `Preview` (`Anteprima`), then press `Upload` (`Carica`).
4. **Send the link and the password** to your friends, ideally over two different channels.

On the chat page you can also add a closing message and background music (MP3 or M4A up to 10 MB), or revoke the link.

### Getting the export file

**Telegram:** in Telegram Desktop, open the chat, choose *Export chat history* and set the format to *Machine-readable JSON*. Use the `result.json` file. HTML exports are rejected.

**WhatsApp, from the phone:** use the `.zip` or `.txt` file you get.

- **Android:** open the chat, tap the three dots, then *More* and *Export chat* (`Altro`, `Esporta chat`).
- **iPhone:** open the chat, tap its name at the top, then *Export chat* (`Esporta chat`).

You don't need to open the `.zip`: only the chat inside is read, and photos and videos are ignored. WhatsApp can be in Italian or English. Good to know:

- On Android, an export without media doesn't say which messages were photos or voice messages: they are all counted as "Other". Export with media to tell them apart.
- The file has no replies or reactions, so the slides about them don't appear.
- The Android format in Italian was checked on a real export. iPhone and English follow [public documentation](https://github.com/Amberword/whatsapp-export-format): if something looks wrong, please [open an issue](https://github.com/fedetammaro/chat-rewind/issues), without posting real chats.

**WhatsApp, from WhatsApp Web:** open the chat, click the three dots at the top and choose *Export chat* (`Esporta chat`). Use the `.md` file you get. The file must come from WhatsApp in Italian, whatever language you chose for Chat Rewind, and look like this, with English dates, 12-hour times and `Tu` ("you") for your own messages:

```markdown
# Esportazione chat WhatsApp: Anna
Data di esportazione: January 2, 2027 at 9:00 AM

---

## January 1, 2026

[12:03 AM] **Anna:** Buon anno!!! 🎉

[12:05 AM] **Tu:**
> _Anna: Buon anno!!! 🎉_
Auguri!
```

## Fun titles

Group chats with at least 3 people end with a leaderboard of fun titles. Private chats get none.

Titles are handed out in the order below. Each one goes to the best-scoring person who doesn't have a title yet, so everyone gets at most one. A small group simply gets fewer titles.

| # | English | Italian | Goes to |
|---|---|---|---|
| 1 | The chatterbox | Il chiacchierone | The most messages in the year |
| 2 | The ghost | Il fantasma | The fewest messages |
| 3 | The novelist | Il romanziere | The longest messages on average (messages with text only) |
| 4 | The night owl | Il nottambulo | The most messages between 00:00 and 04:59 |
| 5 | The icebreaker | Il rompighiaccio | The most conversations started (a conversation starts after 6 hours of silence) |
| 6 | The speedster | Il fulmine | The fastest median reply (a reply answers someone else within 12 hours) |
| 7 | The photographer | Il fotografo | The most photos |
| 8 | The voice actor | Il doppiatore | The most voice messages |
| 9 | The sticker champion | Il re degli sticker | The most stickers |
| 10 | The early bird | Il mattiniero | The most messages between 05:00 and 08:59 |

- Titles 4 to 10 need at least one matching message or reply: nobody becomes "The photographer" with zero photos.
- A tie goes to the name that comes first alphabetically.
- Times are Italian time (Europe/Rome).

The rules live in [`src/core/stats/titles.ts`](src/core/stats/titles.ts), and their names in [`src/web/lib/copy.ts`](src/web/lib/copy.ts).

## Development

You need Node.js 24 or later.

```sh
npm ci
npx playwright install chromium
npm run check   # types, lint, unit tests and browser tests
```

GitHub Actions runs the same checks on every pull request and on `main`, and also installs the Docker image in both languages.

The code is split into `src/core` (parsing, statistics, encryption), `src/server` (API and SQLite storage) and `src/web` (the admin and the viewer, in Svelte).

## License

[MIT](LICENSE). The Italian word list in [`src/core/crypto/wordlist.ts`](src/core/crypto/wordlist.ts) is © 2024 victordargallo, from [diceware](https://github.com/ulif/diceware), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with the changes listed in that file. The English word list in [`src/core/crypto/wordlist-en.ts`](src/core/crypto/wordlist-en.ts) is the large word list © 2016 [Electronic Frontier Foundation](https://www.eff.org/dice), under [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/), with the changes listed in that file.

Chat Rewind is not affiliated with Telegram or WhatsApp.
