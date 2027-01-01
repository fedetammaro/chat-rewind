#!/usr/bin/env bash
# Allowlisted Rewind operations on the Pi, run as an SSH forced command:
#   restrict,command="/home/pi/bin/rewind-ctl" ssh-ed25519 AAAA... rewind-ctl
# The client's command arrives in SSH_ORIGINAL_COMMAND; anything not listed in usage() is refused.
set -euo pipefail

COMPOSE_DIR="${REWIND_COMPOSE_DIR:-$HOME}"            # holds the docker-compose.yml that defines the service
CLONE="${REWIND_CLONE:-$HOME/chat-rewind}"
SERVICE=rewind
CONTAINER=chat-rewind
CADDY=caddy
BACKUPS="$HOME/backups/rewind"
MAX_LOG_LINES=500
CHECK_TRIES="${REWIND_CHECK_TRIES:-20}"                # one a second: a restarted server takes a moment to listen

usage() {
  echo "refused. usage: status | logs [N<=$MAX_LOG_LINES] | check | backup | update <sha, 7-40 hex> | restart | config" >&2
  exit 2
}

check() {
  local code
  code=$(docker exec "$CONTAINER" node -e "fetch('http://127.0.0.1:3000/api/v/AAAAAAAAAAAAAAAAAAAAAA/salt').then(r => console.log(r.status), () => console.log('error'))")
  echo "salt check: $code"
  [[ "$code" == 200 ]]
}

wait_ready() {
  local i out
  for ((i = 1; i <= CHECK_TRIES; i++)); do
    if out=$(check); then echo "$out"; return 0; fi
    (( i < CHECK_TRIES )) && sleep 1
  done
  echo "$out"
  echo "not ready after $CHECK_TRIES checks" >&2
  return 1
}

# Stops the service, copies the database, then brings it back with $1 ('start' or 'up -d').
# If the copy fails only the old container is started, since a new version may migrate the database, and the clone goes back to $2 if given.
backup_then() {
  local dest copied=0
  dest="$BACKUPS/$(date +%F-%H%M%S)"
  docker compose stop "$SERVICE"
  if mkdir -p "$dest" && cp -p "$CLONE"/data/rewind.sqlite* "$dest"/; then copied=1; fi
  if [[ $copied == 0 ]]; then
    docker compose start "$SERVICE"
    echo "backup FAILED: $SERVICE was started again without one" >&2
    if [[ -n "${2:-}" ]]; then
      git -C "$CLONE" reset --hard "$2"
      echo "not updated: clone back on ${2:0:7}" >&2
    fi
    return 1
  fi
  # shellcheck disable=SC2086 # $1 is 'start' or 'up -d' on purpose
  docker compose $1 "$SERVICE"
  echo "backup: $dest"
  ls -l "$dest"
}

read -r cmd arg extra <<< "${SSH_ORIGINAL_COMMAND:-}" || true
[[ -n "${cmd:-}" && -z "${extra:-}" ]] || usage
cd "$COMPOSE_DIR"

case "$cmd" in
  status)
    [[ -z "${arg:-}" ]] || usage
    docker compose ps "$SERVICE"
    git -C "$CLONE" log --oneline -1
    docker inspect -f 'last exit={{.State.ExitCode}} started={{.State.StartedAt}}' "$CONTAINER"
    ;;
  logs)
    n="${arg:-100}"
    if ! [[ "$n" =~ ^[0-9]+$ ]] || (( 10#$n > MAX_LOG_LINES )); then usage; fi
    docker compose logs --no-color --tail "$((10#$n))" "$SERVICE"
    ;;
  check)
    [[ -z "${arg:-}" ]] || usage
    check
    ;;
  backup)
    [[ -z "${arg:-}" ]] || usage
    backup_then start
    ;;
  restart)
    [[ -z "${arg:-}" ]] || usage
    docker compose restart "$SERVICE"
    ;;
  update)
    [[ "${arg:-}" =~ ^[0-9a-f]{7,40}$ ]] || usage
    git -C "$CLONE" fetch --quiet origin main
    target=$(git -C "$CLONE" rev-parse origin/main)
    if [[ "$target" != "$arg"* ]]; then
      echo "refused: origin/main is ${target:0:7}, not $arg" >&2
      exit 3
    fi
    before=$(git -C "$CLONE" rev-parse HEAD)
    git -C "$CLONE" merge --ff-only "$target"
    # Built while the old version still serves; on failure the clone goes back, so status keeps naming what runs.
    if ! docker compose build "$SERVICE"; then
      git -C "$CLONE" reset --hard "$before"
      echo "build failed: clone back on ${before:0:7}, the running version is untouched" >&2
      exit 4
    fi
    backup_then "up -d" "$before"
    git -C "$CLONE" log --oneline -1
    wait_ready
    ;;
  config)
    [[ -z "${arg:-}" ]] || usage
    # The service block, from its key to the next top-level service key.
    awk -v s="  $SERVICE:" '$0 == s {p = 1; print; next} p && /^  [^ #]/ {exit} p' docker-compose.yml
    echo '--- Caddyfile (hostnames hidden)'
    docker exec "$CADDY" cat /etc/caddy/Caddyfile | grep -n -B2 -A8 "$SERVICE" | sed -E 's/([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/<host>/g'
    ;;
  *)
    usage
    ;;
esac
