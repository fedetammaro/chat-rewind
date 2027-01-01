# Deploying Chat Rewind

This guide installs Chat Rewind with Docker on a machine you control. Publishing it on the internet is up to you: section 4 lists what your setup must provide.

How your data is handled is explained in the [README](../README.md#your-chats-stay-yours).

**You need**

- A 64-bit Linux machine that stays on, with Git, [Docker](https://docs.docker.com/engine/install/) and the Compose plugin. A Raspberry Pi 4 is enough, and is what the app was tested on.
- To share recaps: a public HTTPS address that reaches the app, set up the way you prefer.

**HTTPS is required.** Browsers only allow the encryption the app relies on over HTTPS or on `localhost`. Opening `http://<local IP>:3000` from another device does not work.

## 1. Get the code and build it

```sh
git clone https://github.com/fedetammaro/chat-rewind.git
cd chat-rewind
docker compose build
```

Run every later command from this folder. The image builds the web app too, so you don't need Node.js on the machine.

## 2. Choose the admin password and the language

### Admin password

This asks for a password without showing it, and saves only its hash in `.env`. It replaces an existing `.env`, so add any other setting after running it.

```sh
read -rs PW && printf "ADMIN_PASSWORD_HASH='%s'\n" "$(printf '%s' "$PW" | docker run --rm -i chat-rewind node scripts/hash-admin-password.ts)" > .env; unset PW
```

Check that `.env` contains a line like this. Keep the single quotes: the hash contains `$`, which Compose would otherwise interpret.

```sh
ADMIN_PASSWORD_HASH='scrypt$32768$8$1$...$...'
```

Never commit or share this file.

### Language

The admin and every recap are in Italian unless you choose English:

```sh
echo 'APP_LANGUAGE=en' >> .env
```

| `APP_LANGUAGE` | Interface |
|---|---|
| `it`, empty or missing | Italian |
| `en` | English, with British dates and numbers (14 Mar, 18:30, 1,234) |

With any other value the server does not start, and `docker compose logs` says why.

To change it later, edit that line in `.env` and run `docker compose up -d`. No rebuild is needed, but `docker compose restart` is not enough: it does not read `.env` again. Existing recaps switch language too, and their links and passwords keep working. New chat passwords are made of words in the chosen language.

The setting changes neither the time zone, which is always Europe/Rome, nor the exports you can load: see the [README](../README.md#getting-the-export-file).

### Port

If port 3000 is already in use, add `HOST_PORT=3100` (or any free port) to `.env`. Every later `3000` in this guide becomes that port.

## 3. Start it

```sh
mkdir -p data && sudo chown 1000:1000 data   # the container runs as user 1000
docker compose up -d
```

Check that it answers. This prints `200`:

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/v/AAAAAAAAAAAAAAAAAAAAAA/salt
```

If it doesn't, read `docker compose logs`. On the same machine you can already open <http://localhost:3000/admin>.

The database is created in `./data` and survives restarts. Never delete it while you have chats: it also holds the values needed to unlock them.

## 4. Make it reachable by your friends

The app listens on `127.0.0.1:3000` only. Put a reverse proxy or a tunnel of your choice in front of it. How to configure it is outside this guide, but it must do the following:

- **Serve the app over HTTPS.** The app does not work over plain HTTP on a public address.
- **Be the only way in.** Don't publish port 3000 directly.
- **Set the `CF-Connecting-IP` header to the visitor's real IP address, replacing any value sent by the visitor.** The limits on wrong passwords count failures per address using this header. Cloudflare sets it by itself; any other proxy must be told to. Without it, all visitors share one counter, so a few wrong attempts can lock everyone out for 15 minutes. If visitors can choose the value, they can get around the per-address limits.
- **Keep the app's own security headers** instead of overwriting them.

We also recommend an extra login, or a limit to your own network, on `/admin`, `/admin/*`, `/api/admin` and `/api/admin/*`. The admin login stops after 20 wrong attempts in 15 minutes in total, so otherwise a stranger could keep you locked out on purpose. Leave `/r/*`, `/assets/*` and `/api/v/*` open: your friends need them.

## Admin first run

Open `/admin` and log in with the admin password, then choose the passphrase, typed twice. Write the passphrase down offline: it never leaves your browser and cannot be recovered, so losing it makes every chat unreadable to you.

Then [create your first recap](../README.md#create-your-first-recap).

## Updating

Make a backup first (section 5), then:

```sh
git pull --ff-only
docker compose up -d --build
```

Installations from before the language setting stay in Italian: add `APP_LANGUAGE=en` to `.env` to switch.

## 5. Backups

```sh
docker compose stop && cp data/rewind.sqlite* <backup dir>; docker compose start
```

Restore (stop the container, put the files back, fix ownership, start again):

```sh
docker compose stop
rm -f data/rewind.sqlite-wal data/rewind.sqlite-shm   # leftovers would be replayed over the restored file
cp <backup dir>/rewind.sqlite* data/
sudo chown 1000:1000 data/rewind.sqlite*
docker compose start
```

Keep a copy of the backups off the server: losing the database loses `admin_salt`, which makes every chat unreadable to the admin.

Each recap with music adds up to 10 MB to the database and to every backup.

## 6. Remote control over SSH (optional)

`deploy/pi/rewind-ctl.sh` lets a dedicated SSH key run a fixed set of operations on the server and nothing else. It is written for a Raspberry Pi with the user `pi`, a shared `~/docker-compose.yml` and a Caddy container named `caddy`; skip it if that is not your setup:

| Command | Effect |
|---|---|
| `status` | Container state, deployed commit, last exit code |
| `logs [N]` | Last N log lines (default 100, at most 500) |
| `check` | The salt endpoint answers 200, from inside the container |
| `backup` | Stop, copy `rewind.sqlite*` to `~/backups/rewind/<date-time>`, start (Rewind is started again even if the copy fails) |
| `update <sha>` | Fetch; refuse unless `origin/main` is `<sha>`; fast-forward; build while the old version serves; back up; start; check. If the copy fails, the old version is started again and nothing is updated |
| `restart` | Restart the container |
| `config` | The service's compose block and its Caddyfile lines, hostnames replaced by `<host>` |

The paths at the top of the script assume the service is defined in `~/docker-compose.yml` and builds from `~/chat-rewind`: edit them to match your layout.

On your PC, create the key (no passphrase, so it can run unattended: what it can do is limited by the forced command below):

```sh
ssh-keygen -t ed25519 -N '' -C rewind-ctl -f ~/.ssh/rewind_pi
```

Install the script and the key on the Pi in one go (asks for the Pi password once):

```sh
{ cat deploy/pi/rewind-ctl.sh; echo '#--KEY--'; cat ~/.ssh/rewind_pi.pub; } | ssh pi@<pi> '
  set -e; mkdir -p ~/bin ~/.ssh; f=$(mktemp); cat > "$f"
  sed "/^#--KEY--$/,\$d" "$f" > ~/bin/rewind-ctl; chmod 700 ~/bin/rewind-ctl
  key=$(sed "1,/^#--KEY--$/d" "$f"); rm "$f"
  grep -qF "$key" ~/.ssh/authorized_keys 2>/dev/null || echo "restrict,command=\"$HOME/bin/rewind-ctl\" $key" >> ~/.ssh/authorized_keys'
```

Then add a host entry to `~/.ssh/config` on your PC and run commands with it:

```
Host rewind-pi
  HostName <pi>
  User pi
  IdentityFile ~/.ssh/rewind_pi
  IdentitiesOnly yes
```

```sh
ssh rewind-pi status
ssh rewind-pi update e390d95
```

To revoke it, delete the `rewind-ctl` line from `~/.ssh/authorized_keys` on the Pi.
