# Baby tracker backups

Nightly copies of your tracker. Copy this folder into a **new private
repository** (never a public one: it will hold your baby's log and photos).

- `tracker.json`: every entry, the milk stash, growth measurements,
  milestones, health records, the baby profile, names and settings. Phones and
  their tokens are not included.
- `photos/`: the milestone photos, named by the keys `tracker.json` refers to.

A GitHub Action (`.github/workflows/backup.yml`) refreshes both every night and
commits only when something changed, so the commit history is a day-by-day
record.

## Setup (once)

1. Make up a long random backup token (a password manager's generator is
   fine; 32+ characters).
2. Cloudflare dashboard → **Workers & Pages → your Pages project → Settings →
   Variables and Secrets** → add a **Secret** named `BACKUP_TOKEN` with that
   value, for Production. Redeploy once so the app picks it up.
3. In this repo → **Settings → Secrets and variables → Actions**:
   - **Secrets** tab: add `BACKUP_TOKEN` with the same value.
   - **Variables** tab: add `TRACKER_URL`, the app's address (for example
     `https://tracker.example.com`).
4. **Actions → Nightly backup → Run workflow** to check it.

The token can only export, fetch photos for the backup, and restore into an
empty tracker.

## Restoring

See "Restoring from a backup" in the main README. Restore only works into an
empty tracker, so it can never overwrite real data.
