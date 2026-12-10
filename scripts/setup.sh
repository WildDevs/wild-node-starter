#!/usr/bin/env bash
# Setup wizard: rebrand the starter and mount a profile.
# Non-interactive: pass every value as a flag.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

name=""
slug=""
profile=""
http=""
db=""
dialect=""
port=""
pm=""
views=""
auth=""
db_url=""
reinit_git="no"
install="yes"

usage() {
  cat <<'EOF'
Usage: ./scripts/setup.sh [options]

Options:
  --name "<Project Name>"     project title
  --slug <repo-slug>          package and repository name
  --profile <name>            optional preset from profiles/
  --http <fastify|express>    compose the HTTP adapter directly
  --db <sequelize|kysely|drizzle|typeorm|prisma>
                              compose the database adapter directly
  --dialect <dialect>         sqlite | postgres | mysql | mariadb
  --port <port>               HTTP port (default 3000)
  --pm <npm|pnpm|yarn|bun>    package manager (default npm)
  --views <engine>           ejs | eta | twig | dot | jsx (default: none)
  --auth <mode>              allow-all | session (default from profile)
  --db-url <url>              connection URL for non-sqlite dialects
  --reinit-git                replace history with a fresh initial commit
  --no-install                skip the package manager install
  --help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --name) name="$2"; shift 2 ;;
    --slug) slug="$2"; shift 2 ;;
    --profile) profile="$2"; shift 2 ;;
    --http) http="$2"; shift 2 ;;
    --db) db="$2"; shift 2 ;;
    --dialect) dialect="$2"; shift 2 ;;
    --port) port="$2"; shift 2 ;;
    --pm) pm="$2"; shift 2 ;;
    --views) views="$2"; shift 2 ;;
    --auth) auth="$2"; shift 2 ;;
    --db-url) db_url="$2"; shift 2 ;;
    --reinit-git) reinit_git="yes"; shift ;;
    --no-install) install="no"; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

ask() {
  local prompt="$1" default="$2" answer
  printf '%s [%s]: ' "$prompt" "$default" >&2
  read -r answer
  if [ -n "$answer" ]; then printf '%s' "$answer"; else printf '%s' "$default"; fi
}

echo 'Project setup'

if [ -z "$name" ]; then
  name="$(ask 'Project name' 'My App')"
fi
if [ -z "$slug" ]; then
  while true; do
    slug="$(ask 'Repository slug (lowercase, a-z 0-9 and hyphens)' 'my-app')"
    [[ "$slug" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] && break
    echo "Invalid slug: $slug"
  done
fi
if [ -z "$profile" ]; then
  echo 'A few questions. The defaults are a good start if you are new.' >&2
  if [ -z "$http" ]; then
    http="$(ask 'HTTP framework (fastify, express)' 'fastify')"
  fi
  if [ -z "$db" ]; then
    db="$(ask 'Database layer / ORM (sequelize, kysely, drizzle, typeorm, prisma)' 'sequelize')"
  fi
  if [ -z "$auth" ]; then
    rbac_answer="$(ask 'Login, roles and permissions (RBAC)? (y/N)' 'n')"
    case "$rbac_answer" in
      y|Y|yes|ja) auth='session' ;;
      *) auth='allow-all' ;;
    esac
  fi
  if [ -z "$views" ]; then
    views_answer="$(ask 'HTML pages with a view engine? (y/N)' 'n')"
    case "$views_answer" in
      y|Y|yes|ja) views="$(ask 'View engine (ejs, eta, twig, dot, jsx; ejs recommended)' 'ejs')" ;;
      *) views='none' ;;
    esac
  fi
  if [ -z "$dialect" ]; then
    dialect="$(ask 'Database dialect (sqlite recommended for learning)' 'sqlite')"
  fi
fi
if [ -z "$dialect" ]; then
  dialect="$(ask 'Database dialect (sqlite, postgres, mysql, mariadb)' 'sqlite')"
fi
case "$db" in
  kysely|drizzle)
    case "$dialect" in
      sqlite|postgres|mysql) ;;
      *) echo "$db does not support dialect $dialect (have: sqlite postgres mysql)" >&2; exit 2 ;;
    esac
    ;;
esac
if [ -z "$port" ]; then
  port="$(ask 'HTTP port' '3000')"
fi
if [ -z "$pm" ]; then
  if [ -t 0 ]; then
    pm="$(ask 'Package manager (npm, pnpm, yarn, bun)' 'npm')"
  else
    pm="npm"
  fi
fi
if [ "$dialect" != "sqlite" ] && [ -z "$db_url" ]; then
  db_url="$(ask 'Database URL' '')"
fi

mount_args=(--name "$name" --slug "$slug" --dialect "$dialect" --port "$port" --pm "$pm")
[ -n "$profile" ] && mount_args+=(--profile "$profile")
[ -n "$http" ] && mount_args+=(--http "$http")
[ -n "$db" ] && mount_args+=(--db "$db")
[ -n "$views" ] && mount_args+=(--views "$views")
[ -n "$auth" ] && mount_args+=(--auth "$auth")
[ -n "$db_url" ] && mount_args+=(--db-url "$db_url")
[ "$reinit_git" = "yes" ] && mount_args+=(--reinit-git)

if [ -t 0 ] && [ "$reinit_git" = "no" ]; then
  answer="$(ask 'Start a fresh git history for the new project? (y/N)' 'n')"
  case "$answer" in
    y|Y) mount_args+=(--reinit-git) ;;
  esac
fi

node "$root/scripts/mount.mjs" "${mount_args[@]}"

if [ "$install" = "yes" ]; then
  echo
  echo "Installing dependencies with $pm..."
  case "$pm" in
    npm) (cd "$root" && npm install) ;;
    pnpm) (cd "$root" && pnpm install) ;;
    yarn) (cd "$root" && yarn install) ;;
    bun) (cd "$root" && bun install) ;;
    *) echo "Unknown package manager: $pm" >&2; exit 2 ;;
  esac
fi
