#!/usr/bin/env bash
# Pulls a full export from the tracker and any photos it doesn't have
# yet. Photos are private, so they're fetched with the backup token too.
# Run by .github/workflows/backup.yml; also works by hand:
#   TRACKER_URL=https://… BACKUP_TOKEN=… ./scripts/backup.sh
set -euo pipefail
: "${TRACKER_URL:?set TRACKER_URL to the app's address, e.g. https://tracker.example.com}"
BASE=${TRACKER_URL%/}
: "${BACKUP_TOKEN:?set BACKUP_TOKEN}"
AUTH="Authorization: Bearer $BACKUP_TOKEN"

curl -fsS -H "$AUTH" "$BASE/api/export" -o export.tmp.json
jq -e '.app == "baby-tracker"' export.tmp.json >/dev/null || { echo "That isn't an export from this app"; exit 1; }
# Pretty-print with stable key order so each night's diff shows only real changes.
jq -S 'del(.exported_at)' export.tmp.json > tracker.json
rm export.tmp.json

mkdir -p photos
for key in $(jq -r '.photos[]' tracker.json); do
  [[ "$key" =~ ^[0-9a-f-]{36}\.(jpg|png|webp)$ ]] || continue
  [ -f "photos/$key" ] || curl -fsS -H "$AUTH" "$BASE/api/photos/$key" -o "photos/$key"
done
# Drop photos that are no longer used.
for f in photos/*; do
  [ -e "$f" ] || continue
  [ "$(basename "$f")" = ".gitkeep" ] && continue
  jq -e --arg k "$(basename "$f")" '.photos | index($k)' tracker.json >/dev/null || rm "$f"
done
t() { jq "[.tables.$1[] | select((.deleted // 0) == 0)] | length" tracker.json; }
echo "entries: $(t events), stash bags: $(t stash), measurements: $(t growth), milestones: $(jq '[.tables.milestones[] | select(.achieved_on)] | length' tracker.json), photos: $(ls photos | grep -vc gitkeep || true)"
