#!/usr/bin/env bash
# Installs the backend on an Ubuntu server: PostgreSQL, the API and HTTPS.
#
#   sudo bash deploy/setup.sh                first install, or update to the latest code
#   sudo bash deploy/setup.sh --reload-demo  WIPES the database and loads the demo data again
#   sudo bash deploy/setup.sh --shared       for a server that already runs other systems: installs no
#                                            packages and starts no web server, only this project's own
#                                            containers on a local port (remembered for later runs)
#
# Passwords are typed here on the server. They are never stored in the repository.
set -euo pipefail
cd "$(dirname "$0")"

RELOAD_DEMO=no
SHARED=no
for option in "$@"; do
  case "$option" in
    --reload-demo) RELOAD_DEMO=yes ;;
    --shared) SHARED=yes ;;
    *) echo "Unknown option: $option" >&2; exit 1 ;;
  esac
done
[[ ! -f .env ]] || ! grep -q '^LOCAL_PORT=' .env || SHARED=yes
LOCAL_PORT=4100

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
confirm() { local a; read -rp "$1 [y/N] " a; [[ $a == [yY]* ]]; }

ask_password() { # ask_password VARIABLE "label"
  local first second
  while true; do
    read -rsp "$2 (8+ characters, letters and numbers): " first; echo
    if (( ${#first} < 8 || ${#first} > 72 )) || [[ ! $first =~ [0-9] || ! $first =~ [A-Za-z] ]]; then
      echo "Use 8 to 72 characters with at least one letter and one number."; continue
    fi
    read -rsp "Type it again: " second; echo
    [[ $first == "$second" ]] && break
    echo "The two passwords are different."
  done
  printf -v "$1" '%s' "$first"
}

[[ $EUID -eq 0 ]] || fail "Run it with sudo: sudo bash deploy/setup.sh"
command -v apt-get >/dev/null || fail "This script is for Ubuntu."

# ── 1. Docker, and swap on small servers (the build needs about 1.5 GB) ──
if [[ $SHARED == yes ]]; then
  for tool in docker curl ss openssl; do
    command -v "$tool" >/dev/null || fail "$tool is missing. Nothing is installed on a shared server, so install it yourself first."
  done
  docker compose version >/dev/null 2>&1 || fail "Docker Compose is missing. Nothing is installed on a shared server, so install it yourself first."
  export COMPOSE_FILE="$PWD/docker-compose.yml:$PWD/docker-compose.shared.yml"
else
  if ! docker compose version >/dev/null 2>&1; then
    say "Installing Docker"
    apt-get update -q
    if command -v docker >/dev/null; then
      apt-get install -yq docker-compose-v2 || fail "Docker is installed without Compose. Install the Docker Compose plugin, then run this again."
    else
      apt-get install -yq docker.io docker-compose-v2
    fi
    systemctl enable --now docker
  fi
  for tool in curl:curl ss:iproute2 openssl:openssl; do
    command -v "${tool%%:*}" >/dev/null || apt-get install -yq "${tool#*:}"
  done
  if (( $(awk '/MemTotal|SwapTotal/ {s += $2} END {print int(s / 1024)}' /proc/meminfo) < 2000 )) && [[ ! -e /swapfile ]]; then
    say "Adding 2 GB of swap (this server has little memory)"
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    echo "/swapfile none swap sw 0 0" >> /etc/fstab
  fi
fi

# ── 2. Settings (first run only) ──
if [[ ! -f .env ]]; then
  read -rp "Domain for the backend, for example api.example.com: " DOMAIN
  DOMAIN=${DOMAIN,,}; DOMAIN=${DOMAIN#http*://}; DOMAIN=${DOMAIN%%/*}
  [[ $DOMAIN =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] || fail "'$DOMAIN' is not a domain name."
  umask 077
  cat > .env <<EOF
# Written by deploy/setup.sh. Keep this file on the server only.
DOMAIN=$DOMAIN
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
# The website that may call this API
CORS_ORIGIN=https://danielmsadi.github.io
SITE_URL=https://danielmsadi.github.io/isd-csci426-phase1
# Optional: real emails, for example smtp.gmail.com with an app password.
# Put values in 'single quotes'.
# The demo students have made-up @liu.edu.lb addresses, so with this on, emails
# about them are really sent to that domain.
SMTP_HOST=
SMTP_USER=
SMTP_PASS=
EOF
  umask 022
fi
DOMAIN=$(sed -n 's/^DOMAIN=//p' .env)
# Asked again on later runs until there is one.
if ! grep -qE '^(ANTHROPIC|OPENROUTER)_API_KEY=.' .env; then
  read -rsp "OpenRouter or Claude API key for the AI advisor (hidden while you paste; Enter to skip): " key; echo
  key=${key//[[:space:]]/}
  if [[ $key =~ ^sk-(ant|or)-[A-Za-z0-9_-]+$ ]]; then
    if [[ $key == sk-ant-* ]]; then name=ANTHROPIC_API_KEY; else name=OPENROUTER_API_KEY; fi
    [[ -z $(tail -c 1 .env) ]] || echo >> .env
    echo "$name=$key" >> .env
  elif [[ -n $key ]]; then
    fail "That is not an OpenRouter key (sk-or-...) or a Claude key (sk-ant-...). Run the script again."
  else
    echo "Skipped: the advisor answers with its built-in rules. Run this script again to add a key."
  fi
fi

# ── 3. Checks before touching anything that is already running ──
if [[ $SHARED == yes ]]; then
  # COMPOSE_FILE makes a plain "docker compose" in this folder use the shared settings too.
  grep -q '^LOCAL_PORT=' .env || printf 'LOCAL_PORT=%s\nCOMPOSE_FILE=docker-compose.yml:docker-compose.shared.yml\n' "$LOCAL_PORT" >> .env
  LOCAL_PORT=$(sed -n 's/^LOCAL_PORT=//p' .env)
  if [[ -z $(docker compose ps -q api) && -n $(ss -ltnH "sport = :$LOCAL_PORT") ]]; then
    fail "Port $LOCAL_PORT is already used by something else, so nothing was started. Set another LOCAL_PORT in deploy/.env."
  fi
elif [[ -z $(docker compose ps -q caddy) ]]; then
  busy=$(ss -ltnpH '( sport = :80 or sport = :443 )')
  [[ -z $busy ]] || fail "Another program already uses port 80 or 443, so nothing was started:
$busy"
fi
public_ip=$(curl -4fsS --max-time 10 https://api.ipify.org || true)
domain_ip=$(getent ahostsv4 "$DOMAIN" | awk 'NR == 1 {print $1}' || true)
if [[ -z $domain_ip || $domain_ip != "$public_ip" ]]; then
  echo "$DOMAIN points to '${domain_ip:-nothing yet}', but this server is '${public_ip:-unknown}'."
  echo "HTTPS only works once the domain's A record points to this server."
  confirm "Continue anyway?" || exit 1
fi

# ── 4. Build and start the database ──
say "Building (a few minutes the first time)"
docker compose build api
docker compose up -d --wait db
query() { docker compose exec -T db psql -U liu -d university -tAc "$1" </dev/null; }
users=0
[[ -z $(query "SELECT to_regclass('public.users')") ]] || users=$(query "SELECT COUNT(*) FROM users")

# ── 5. Data and administrator, before the site is reachable ──
if [[ $RELOAD_DEMO == yes && $users -gt 0 ]]; then
  confirm "This DELETES everything in the database ($users accounts). Are you sure?" || exit 1
fi
if [[ $users -eq 0 || $RELOAD_DEMO == yes ]]; then
  say "Your administrator account"
  while true; do
    read -rp "Email (Enter for admin@liu.edu.lb): " ADMIN_EMAIL
    ADMIN_EMAIL=${ADMIN_EMAIL:-admin@liu.edu.lb}
    [[ $ADMIN_EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] && break
    echo "Enter a valid email address."
  done
  ask_password ADMIN_PASSWORD "Administrator password"
  say "Demo students (student@liu.edu.lb, maya@liu.edu.lb and the others share one password)"
  ask_password DEMO_STUDENT_PASSWORD "Demo student password"
  # The other sample staff account (finance@liu.edu.lb) gets a random password.
  DEMO_ADMIN_PASSWORD="$(openssl rand -hex 16)a1"
  export ADMIN_EMAIL ADMIN_PASSWORD DEMO_STUDENT_PASSWORD DEMO_ADMIN_PASSWORD
  docker compose stop $([[ $SHARED == yes ]] || echo caddy) api >/dev/null 2>&1 || true
  say "Loading the demo data"
  docker compose run --rm -T \
    -e ADMIN_EMAIL -e ADMIN_PASSWORD -e DEMO_STUDENT_PASSWORD -e DEMO_ADMIN_PASSWORD \
    api node --disable-warning=ExperimentalWarning server/src/db/demo.js </dev/null
fi

# ── 6. Start everything and wait for the certificate ──
say "Starting"
docker compose up -d --wait
if [[ $SHARED == yes ]]; then
  curl -fsS --noproxy '*' --max-time 5 "http://127.0.0.1:$LOCAL_PORT/api/health" >/dev/null || fail "The API does not answer on port $LOCAL_PORT."
  say "Ready on this server: http://127.0.0.1:$LOCAL_PORT"
  echo "Last step: send $DOMAIN to that address in the server's own web server. For Caddy:"
  printf '\n%s {\n\tencode gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$DOMAIN" "$LOCAL_PORT"
  exit 0
fi
say "Waiting for HTTPS on $DOMAIN"
for _ in $(seq 30); do
  if curl -fsS --noproxy '*' --max-time 5 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/health" >/dev/null 2>&1; then
    say "Ready: https://$DOMAIN/api/health"
    exit 0
  fi
  sleep 4
done
docker compose logs --tail 15 caddy
fail "The backend runs, but there is no HTTPS certificate yet. Check that $DOMAIN points to this server and that ports 80 and 443 are open in the Oracle Security List, then run this script again."
