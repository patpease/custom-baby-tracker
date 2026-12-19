#!/usr/bin/env bash
# One-time Cloudflare setup and first deploy. Safe to re-run: every step checks
# whether it is already done, and secrets that are already set are left alone.
#
#   PROJECT=smith-tracker DOMAIN=tracker.example.com APP_NAME="Ava’s Tracker" npm run setup
#
# PROJECT   short lowercase name, used for the Pages project (PROJECT.pages.dev,
#           so it must be unique across Cloudflare), the D1 database and the
#           photo bucket. Avoid the baby's name: these names can be public.
# DOMAIN    optional custom domain on a zone in your Cloudflare account. Without
#           it the app lives at https://PROJECT.pages.dev.
# APP_NAME  optional name for the home-screen icon (default "Baby Tracker").
# APP_ICON  optional friend on the home-screen icon: elephant (default), lion or bear.
# APP_ICON_BOW  optional; false draws that icon without the bow (for a boy).
#
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
# Token permissions:
#   Account · Cloudflare Pages · Edit
#   Account · D1 · Edit
#   Account · Workers R2 Storage · Edit
#   Account · Workers Scripts · Edit     (the reminders Worker)
#   Zone · DNS · Edit and Zone · Zone · Read   (only with DOMAIN)
set -euo pipefail

: "${PROJECT:?set PROJECT, e.g. PROJECT=smith-tracker}"
[[ "$PROJECT" =~ ^[a-z0-9][a-z0-9-]{1,40}$ ]] || { echo "PROJECT: lowercase letters, digits and dashes only"; exit 1; }
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
DOMAIN=${DOMAIN:-}
DB=$PROJECT
BUCKET=$PROJECT-photos
URL=https://${DOMAIN:-$PROJECT.pages.dev}
API=https://api.cloudflare.com/client/v4
cf() { curl -fsS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'Content-Type: application/json' "$@"; }
jsget() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(eval(process.argv[1])??"")})' "$1"; }
SECRETS_OUT=${SECRETS_OUT:-.setup-secrets.txt}
toml() { sed -i.bak -E "$1" "$2" && rm -f "$2.bak"; }

echo "▸ Checking the token"
cf "$API/user/tokens/verify" | grep -q '"active"' || { echo "token is not active"; exit 1; }

echo "▸ D1 database $DB"
DB_ID=$(cf "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database?name=$DB" | jsget "r.result.find(d=>d.name==='$DB')?.uuid")
if [ -z "$DB_ID" ]; then
  DB_ID=$(cf -X POST "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database" -d "{\"name\":\"$DB\"}" | jsget "r.result.uuid")
  echo "  created $DB_ID"
else
  echo "  exists $DB_ID"
fi

echo "▸ Writing names into wrangler.toml and cron/wrangler.toml"
toml "s/^name = \".*\"/name = \"$PROJECT\"/; s/^database_name = \".*\"/database_name = \"$DB\"/; s/^database_id = \".*\"/database_id = \"$DB_ID\"/; s/^bucket_name = \".*\"/bucket_name = \"$BUCKET\"/" wrangler.toml
toml "s/^name = \".*\"/name = \"$PROJECT-reminders\"/; s/^database_name = \".*\"/database_name = \"$DB\"/; s/^database_id = \".*\"/database_id = \"$DB_ID\"/; s#^APP_URL = \".*\"#APP_URL = \"$URL\"#" cron/wrangler.toml

echo "▸ Migrations"
npx wrangler d1 migrations apply DB --remote

echo "▸ Photo bucket $BUCKET"
npx wrangler r2 bucket create "$BUCKET" >/dev/null 2>&1 && echo "  created" || echo "  exists (or check the dashboard)"

echo "▸ Pages project $PROJECT"
if ! cf "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PROJECT" >/dev/null 2>&1; then
  npx wrangler pages project create "$PROJECT" --production-branch main
fi

echo "▸ Setup code"
EXISTING_SECRETS=$(npx wrangler pages secret list --project-name "$PROJECT" 2>/dev/null || true)
if ! grep -q SETUP_CODE <<<"$EXISTING_SECRETS"; then
  SETUP_CODE=$(node -e 'const w="trunk ear peanut lilac moon star cloud bow heart puddle river meadow tusk herd pebble acorn".split(" ");const r=crypto.getRandomValues(new Uint32Array(5));console.log([...r].slice(0,4).map(n=>w[n%w.length]).join("-")+"-"+(1000+r[4]%9000))')
  printf 'SETUP_CODE=%s\n' "$SETUP_CODE" >> "$SECRETS_OUT"
  chmod 600 "$SECRETS_OUT"
  printf '%s' "$SETUP_CODE" | npx wrangler pages secret put SETUP_CODE --project-name "$PROJECT"
  echo "  SETUP_CODE set (saved in $SECRETS_OUT, which git ignores)"
else
  echo "  SETUP_CODE already set; leaving it"
fi

echo "▸ Deploy"
APP_NAME=${APP_NAME:-} APP_ICON=${APP_ICON:-} APP_ICON_BOW=${APP_ICON_BOW:-} npm run deploy
npx wrangler deploy -c cron/wrangler.toml

if [ -n "$DOMAIN" ]; then
  echo "▸ Custom domain $DOMAIN"
  cf -X POST "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PROJECT/domains" -d "{\"name\":\"$DOMAIN\"}" >/dev/null 2>&1 \
    && echo "  attached" || echo "  already attached (or attach failed — check the dashboard)"
  ZONE=${DOMAIN#*.}
  SUB=${DOMAIN%%.*}
  ZONE_ID=$(cf "$API/zones?name=$ZONE" | jsget "r.result[0]?.id")
  if [ -n "$ZONE_ID" ]; then
    EXISTING=$(cf "$API/zones/$ZONE_ID/dns_records?name=$DOMAIN" | jsget "r.result.length")
    if [ "$EXISTING" = "0" ]; then
      cf -X POST "$API/zones/$ZONE_ID/dns_records" \
        -d "{\"type\":\"CNAME\",\"name\":\"$SUB\",\"content\":\"$PROJECT.pages.dev\",\"proxied\":true,\"comment\":\"baby tracker\"}" >/dev/null
      echo "  DNS record created"
    else
      echo "  DNS record exists"
    fi
  else
    echo "  $ZONE isn't a zone in this account: add the CNAME $SUB → $PROJECT.pages.dev yourself"
  fi
fi

echo
echo "✓ Done. Open $URL in Safari on the first phone."
echo "  Commit the updated wrangler.toml and cron/wrangler.toml so deploys from GitHub use them."
